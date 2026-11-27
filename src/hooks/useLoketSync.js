import { useCallback, useEffect, useRef, useState } from 'react';

function playQueueChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const notes = [587.33, 880.0];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.24);
    });
    window.setTimeout(() => ctx.close().catch(() => {}), 700);
  } catch {
    // Autoplay policy or audio unsupported; ignore silently
  }
}

export function useLoketSync({ loketId = 'LOKET-01', role = 'staff', visitorId = '' } = {}) {
  const [queue, setQueue] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [connected, setConnected] = useState(false);
  const [transport, setTransport] = useState('connecting');
  const [endedNoticeRevision, setEndedNoticeRevision] = useState(0);
  const [lanIp, setLanIp] = useState('');
  const [peerPresence, setPeerPresence] = useState({ status: 'idle', previewText: '' });

  const revisionRef = useRef(-1);
  const prevQueueLenRef = useRef(0);
  const bcRef = useRef(null);
  const stateRef = useRef({ queue: [], activeSession: null, revision: 0 });
  const presenceTimerRef = useRef(null);
  const lastPresenceSentRef = useRef({ status: 'idle', previewText: '', at: 0 });
  const hasRelayApiRef = useRef(
    typeof window !== 'undefined' && !window.location.hostname.endsWith('.github.io'),
  );

  useEffect(() => {
    stateRef.current = { queue, activeSession, revision: Math.max(0, revisionRef.current) };
  }, [queue, activeSession]);

  const clearPeerPresence = useCallback(() => {
    if (presenceTimerRef.current) {
      window.clearTimeout(presenceTimerRef.current);
      presenceTimerRef.current = null;
    }
    setPeerPresence({ status: 'idle', previewText: '' });
  }, []);

  const handlePresenceEvent = useCallback(
    (msg) => {
      if (
        !msg ||
        msg.type !== 'PRESENCE' ||
        msg.loketId !== loketId ||
        !msg.senderRole ||
        msg.senderRole === role
      ) {
        return;
      }
      if (presenceTimerRef.current) {
        window.clearTimeout(presenceTimerRef.current);
        presenceTimerRef.current = null;
      }
      if (msg.status === 'idle') {
        setPeerPresence({ status: 'idle', previewText: '' });
        return;
      }
      setPeerPresence({ status: msg.status, previewText: msg.previewText || '' });
      presenceTimerRef.current = window.setTimeout(() => {
        setPeerPresence({ status: 'idle', previewText: '' });
      }, 4000);
    },
    [loketId, role],
  );

  const applySnapshot = useCallback(
    (payload) => {
      if (!payload || payload.loketId !== loketId) return;
      if (payload.type === 'SESSION_ENDED') {
        if (typeof payload.revision === 'number' && payload.revision <= revisionRef.current) return;
        if (typeof payload.revision === 'number') revisionRef.current = payload.revision;
        setActiveSession(null);
        clearPeerPresence();
        if (role === 'visitor' && (!payload.visitorId || payload.visitorId === visitorId)) {
          setEndedNoticeRevision((n) => n + 1);
        }
        return;
      }

      if (payload.type !== 'SNAPSHOT') return;
      if (typeof payload.revision === 'number' && payload.revision < revisionRef.current) return;
      if (typeof payload.revision === 'number') revisionRef.current = payload.revision;

      const nextQueue = Array.isArray(payload.queue) ? payload.queue : [];
      if (role === 'staff' && nextQueue.length > prevQueueLenRef.current) {
        playQueueChime();
      }
      prevQueueLenRef.current = nextQueue.length;

      if (!payload.activeSession) {
        clearPeerPresence();
      }
      setQueue(nextQueue);
      setActiveSession(payload.activeSession || null);
    },
    [loketId, role, visitorId, clearPeerPresence],
  );

  // Fetch LAN IPv4 for QR Code generation when opened via localhost
  useEffect(() => {
    if (!hasRelayApiRef.current) return undefined;
    let active = true;
    fetch('/api/host-info')
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) {
          hasRelayApiRef.current = false;
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (active && data?.lanIp) setLanIp(data.lanIp);
      })
      .catch(() => {
        hasRelayApiRef.current = false;
      });
    return () => {
      active = false;
    };
  }, []);

  // Connect SSE Relay + BroadcastChannel mirror fallback
  useEffect(() => {
    let es = null;
    let closed = false;

    const bc =
      typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel(`affacadera-loket:${loketId}`)
        : null;
    bcRef.current = bc;

    if (bc) {
      bc.onmessage = (event) => {
        const msg = event.data;
        if (!msg) return;
        if (msg.type === 'PRESENCE') {
          handlePresenceEvent(msg);
          return;
        }
        if (msg.type === 'BC_PING_REQUEST' && role === 'staff') {
          bc.postMessage({
            type: 'SNAPSHOT',
            loketId,
            revision: stateRef.current.revision,
            queue: stateRef.current.queue,
            activeSession: stateRef.current.activeSession,
          });
          return;
        }
        applySnapshot(msg);
      };
      if (role === 'visitor') {
        bc.postMessage({ type: 'BC_PING_REQUEST', loketId });
      }
    }

    if (!hasRelayApiRef.current) {
      if (bc) {
        setTransport('broadcast');
        setConnected(true);
      }
      return () => {
        closed = true;
        clearPeerPresence();
        if (bc) bc.close();
        bcRef.current = null;
      };
    }

    const streamUrl = `/api/relay/stream?loket=${encodeURIComponent(loketId)}&role=${encodeURIComponent(
      role,
    )}&visitorId=${encodeURIComponent(visitorId)}`;

    try {
      es = new EventSource(streamUrl);
      es.onopen = () => {
        if (!closed) {
          setConnected(true);
          setTransport('sse');
        }
      };
      es.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          if (parsed?.type === 'PRESENCE') {
            handlePresenceEvent(parsed);
          } else {
            applySnapshot(parsed);
          }
          if (!closed) {
            setConnected(true);
            setTransport('sse');
          }
        } catch {
          // Ignore malformed event
        }
      };
      es.onerror = () => {
        if (!hasRelayApiRef.current && es) {
          es.close();
          es = null;
        }
        if (!closed && bc) {
          setTransport('broadcast');
          setConnected(true);
        }
      };
    } catch {
      if (bc) {
        setTransport('broadcast');
        setConnected(true);
      }
    }

    return () => {
      closed = true;
      clearPeerPresence();
      if (es) es.close();
      if (bc) bc.close();
      bcRef.current = null;
    };
  }, [loketId, role, visitorId, applySnapshot, handlePresenceEvent, clearPeerPresence]);

  const sendAction = useCallback(
    async (actionPayload) => {
      const fullPayload = { loketId, ...actionPayload };
      if (hasRelayApiRef.current) {
        try {
          const res = await fetch('/api/relay/action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(fullPayload),
          });
          const ct = res.headers.get('content-type') || '';
          if (res.ok && ct.includes('application/json')) {
            const data = await res.json();
            applySnapshot(data);
            return { ok: true, data };
          }
          if (res.status === 404 || res.status === 405) {
            hasRelayApiRef.current = false;
          }
        } catch {
          hasRelayApiRef.current = false;
        }
      }

      // Local BroadcastChannel serverless fallback
      const nextRevision = (revisionRef.current < 0 ? 0 : revisionRef.current) + 1;
      let nextQueue = [...stateRef.current.queue];
      let nextSession = stateRef.current.activeSession;

      if (fullPayload.type === 'VISITOR_JOIN_QUEUE') {
        nextQueue = nextQueue.filter((q) => q.visitorId !== fullPayload.visitorId);
        nextQueue.push({
          visitorId: fullPayload.visitorId,
          label: fullPayload.label || `Pengunjung #${String(nextQueue.length + 1).padStart(2, '0')}`,
          preferredMode: fullPayload.preferredMode || 'stt',
          consent: Boolean(fullPayload.consent),
          joinedAt: new Date().toISOString(),
        });
      } else if (fullPayload.type === 'VISITOR_CANCEL_QUEUE') {
        nextQueue = nextQueue.filter((q) => q.visitorId !== fullPayload.visitorId);
      } else if (fullPayload.type === 'STAFF_ACCEPT_VISITOR') {
        const entry = nextQueue.find((q) => q.visitorId === fullPayload.visitorId);
        if (entry) {
          nextQueue = nextQueue.filter((q) => q.visitorId !== fullPayload.visitorId);
          nextSession = {
            visitorId: entry.visitorId,
            visitorLabel: entry.label,
            step: entry.preferredMode === 'bisindo' ? 1 : 2,
            mode: entry.preferredMode,
            templateId: fullPayload.templateId || 'pangan-kesehatan',
            consent: entry.preferredMode === 'bisindo' ? false : Boolean(entry.consent),
            messages: [],
            docs: {},
            docQuestions: {},
            teach: { documents: '', next: '', discussed: false, matched: false },
            agreement: { text: '', confirmed: false },
          };
        }
      } else if (fullPayload.type === 'SESSION_UPDATE' && nextSession) {
        nextSession = {
          ...fullPayload.session,
          visitorId: nextSession.visitorId,
          visitorLabel: nextSession.visitorLabel,
        };
      } else if (fullPayload.type === 'STAFF_END_SESSION' && fullPayload.senderRole === 'staff') {
        const endedId = nextSession?.visitorId || null;
        nextSession = null;
        const endMsg = {
          type: 'SESSION_ENDED',
          loketId,
          visitorId: endedId,
          revision: nextRevision,
        };
        bcRef.current?.postMessage(endMsg);
      }

      const snap = {
        type: 'SNAPSHOT',
        loketId,
        revision: nextRevision,
        queue: nextQueue,
        activeSession: nextSession,
      };
      applySnapshot(snap);
      bcRef.current?.postMessage(snap);
      return { ok: true, data: snap };
    },
    [loketId, applySnapshot],
  );

  const joinQueue = useCallback(
    ({ preferredMode, consent, label }) =>
      sendAction({ type: 'VISITOR_JOIN_QUEUE', visitorId, preferredMode, consent, label }),
    [sendAction, visitorId],
  );

  const cancelQueue = useCallback(
    () => sendAction({ type: 'VISITOR_CANCEL_QUEUE', visitorId }),
    [sendAction, visitorId],
  );

  const acceptVisitor = useCallback(
    (targetVisitorId, templateId) =>
      sendAction({ type: 'STAFF_ACCEPT_VISITOR', visitorId: targetVisitorId, templateId }),
    [sendAction],
  );

  const updateSharedSession = useCallback(
    (updater) => {
      const current = stateRef.current.activeSession;
      if (!current) return Promise.resolve({ ok: false });
      const nextSession = typeof updater === 'function' ? updater(current) : updater;
      // Optimistic local update for zero-lag typing/UI feedback
      setActiveSession(nextSession);
      return sendAction({
        type: 'SESSION_UPDATE',
        updaterRole: role,
        session: nextSession,
      });
    },
    [sendAction, role],
  );

  const endSessionAsStaff = useCallback(() => {
    if (role !== 'staff') return Promise.resolve({ ok: false });
    return sendAction({ type: 'STAFF_END_SESSION', senderRole: 'staff' });
  }, [sendAction, role]);

  const sendPresence = useCallback(
    (status, previewText = '') => {
      const cleanStatus = ['speaking', 'typing', 'idle'].includes(status) ? status : 'idle';
      const cleanPreview = String(previewText || '').slice(0, 180);
      const prev = lastPresenceSentRef.current;
      const now = Date.now();

      if (cleanStatus === 'idle' && prev.status === 'idle') return;
      if (cleanStatus === 'typing' && prev.status === 'typing' && now - prev.at < 900) return;
      if (cleanStatus === 'speaking' && prev.status === 'speaking') {
        if (cleanPreview === prev.previewText && now - prev.at < 900) return;
        if (now - prev.at < 260) return;
      }

      lastPresenceSentRef.current = {
        status: cleanStatus,
        previewText: cleanPreview,
        at: now,
      };

      const msg = {
        type: 'PRESENCE',
        loketId,
        senderRole: role,
        status: cleanStatus,
        previewText: cleanPreview,
      };
      bcRef.current?.postMessage(msg);

      if (hasRelayApiRef.current) {
        fetch('/api/relay/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            loketId,
            type: 'PRESENCE_UPDATE',
            senderRole: role,
            status: cleanStatus,
            previewText: cleanPreview,
          }),
        }).catch(() => {});
      }
    },
    [loketId, role],
  );

  return {
    queue,
    activeSession,
    connected,
    transport,
    lanIp,
    endedNoticeRevision,
    peerPresence,
    joinQueue,
    cancelQueue,
    acceptVisitor,
    updateSharedSession,
    endSessionAsStaff,
    sendPresence,
  };
}
