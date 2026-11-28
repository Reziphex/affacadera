import { useCallback, useEffect, useRef, useState } from 'react';

const CLOUD_RELAY_BASE = 'https://ntfy.sh';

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

function buildCloudTopic(loketId, roomId) {
  const safeLoket = String(loketId || 'loket-01')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  const safeRoom = String(roomId || 'demo')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  return `affacadera-v1-${safeLoket}-${safeRoom}`;
}

export function useLoketSync({ loketId = 'LOKET-01', roomId = 'demo', role = 'staff', visitorId = '' } = {}) {
  const [queue, setQueue] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [connected, setConnected] = useState(false);
  const [transport, setTransport] = useState('connecting');
  const [endedNoticeRevision, setEndedNoticeRevision] = useState(0);
  const [lanIp, setLanIp] = useState('');
  const [peerPresence, setPeerPresence] = useState({ status: 'idle', previewText: '' });

  const clientIdRef = useRef(`cl-${Math.random().toString(36).slice(2, 10)}`);
  const revisionRef = useRef(-1);
  const prevQueueLenRef = useRef(0);
  const bcRef = useRef(null);
  const stateRef = useRef({ queue: [], activeSession: null, revision: 0 });
  const presenceTimerRef = useRef(null);
  const lastPresenceSentRef = useRef({ status: 'idle', previewText: '', at: 0 });
  const pendingJoinRef = useRef(null);
  const hasRelayApiRef = useRef(
    typeof window !== 'undefined' && !window.location.hostname.endsWith('.github.io'),
  );

  const cloudTopic = buildCloudTopic(loketId, roomId);

  useEffect(() => {
    stateRef.current = { queue, activeSession, revision: Math.max(0, revisionRef.current) };
    // Clear pending join retry once acknowledged in queue or accepted into active session
    if (
      pendingJoinRef.current &&
      (queue.some((q) => q.visitorId === visitorId) || activeSession?.visitorId === visitorId)
    ) {
      pendingJoinRef.current = null;
    }
  }, [queue, activeSession, visitorId]);

  const publishCloud = useCallback(
    async (payload) => {
      try {
        const envelope = { ...payload, _cid: clientIdRef.current };
        // ?cache=no ensures zero message retention on the relay & avoids CORS preflight
        await fetch(`${CLOUD_RELAY_BASE}/${encodeURIComponent(cloudTopic)}?cache=no`, {
          method: 'POST',
          body: JSON.stringify(envelope),
        });
      } catch {
        // Network error; BroadcastChannel still handles same-device sync
      }
    },
    [cloudTopic],
  );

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
          pendingJoinRef.current = null;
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

  // Authoritative state reducer executed by Staff in serverless (Cloud / BroadcastChannel) mode
  const applyServerlessActionAsStaff = useCallback(
    (fullPayload) => {
      const nextRevision = (revisionRef.current < 0 ? 0 : revisionRef.current) + 1;
      let nextQueue = [...stateRef.current.queue];
      let nextSession = stateRef.current.activeSession;
      let endMsg = null;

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
        endMsg = {
          type: 'SESSION_ENDED',
          loketId,
          visitorId: endedId,
          revision: nextRevision,
        };
      }

      const snap = {
        type: 'SNAPSHOT',
        loketId,
        revision: nextRevision,
        queue: nextQueue,
        activeSession: nextSession,
      };

      if (endMsg) {
        applySnapshot(endMsg);
        bcRef.current?.postMessage(endMsg);
        publishCloud(endMsg);
      }
      applySnapshot(snap);
      bcRef.current?.postMessage(snap);
      publishCloud(snap);
      return snap;
    },
    [loketId, applySnapshot, publishCloud],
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

  // Retry VISITOR_JOIN_QUEUE every 3s if waiting and not yet acknowledged by Staff
  useEffect(() => {
    if (role !== 'visitor' || hasRelayApiRef.current) return undefined;
    const timer = window.setInterval(() => {
      const pending = pendingJoinRef.current;
      if (!pending) return;
      const alreadyAck =
        stateRef.current.queue.some((q) => q.visitorId === visitorId) ||
        stateRef.current.activeSession?.visitorId === visitorId;
      if (alreadyAck) {
        pendingJoinRef.current = null;
        return;
      }
      const actionMsg = { type: 'ACTION', loketId, action: pending };
      bcRef.current?.postMessage(actionMsg);
      publishCloud(actionMsg);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [role, loketId, visitorId, publishCloud]);

  // Connect Local SSE Relay OR Zero-Retention Cloud SSE Relay + BroadcastChannel mirror
  useEffect(() => {
    let localEs = null;
    let cloudEs = null;
    let closed = false;

    const handleIncomingMessage = (msg) => {
      if (!msg || msg._cid === clientIdRef.current) return;
      if (msg.loketId && msg.loketId !== loketId) return;

      if (msg.type === 'PRESENCE') {
        handlePresenceEvent(msg);
        return;
      }
      if ((msg.type === 'BC_PING_REQUEST' || msg.type === 'PING_SYNC') && role === 'staff') {
        const snap = {
          type: 'SNAPSHOT',
          loketId,
          revision: stateRef.current.revision,
          queue: stateRef.current.queue,
          activeSession: stateRef.current.activeSession,
        };
        bcRef.current?.postMessage(snap);
        if (!hasRelayApiRef.current) {
          publishCloud(snap);
        }
        return;
      }
      if (msg.type === 'ACTION' && msg.action && role === 'staff') {
        applyServerlessActionAsStaff(msg.action);
        return;
      }
      applySnapshot(msg);
    };

    const bc =
      typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel(`affacadera-loket:${loketId}:${roomId}`)
        : null;
    bcRef.current = bc;

    if (bc) {
      bc.onmessage = (event) => handleIncomingMessage(event.data);
      if (role === 'visitor') {
        bc.postMessage({ type: 'BC_PING_REQUEST', loketId, _cid: clientIdRef.current });
      }
    }

    const startCloudRelay = () => {
      if (closed || cloudEs) return;
      try {
        cloudEs = new EventSource(`${CLOUD_RELAY_BASE}/${encodeURIComponent(cloudTopic)}/sse`);
        cloudEs.onopen = () => {
          if (closed) return;
          setConnected(true);
          setTransport('cloud');
          if (role === 'visitor') {
            publishCloud({ type: 'PING_SYNC', loketId, visitorId });
            if (pendingJoinRef.current) {
              publishCloud({ type: 'ACTION', loketId, action: pendingJoinRef.current });
            }
          }
        };
        cloudEs.onmessage = (event) => {
          try {
            const env = JSON.parse(event.data);
            if (env?.event !== 'message' || typeof env.message !== 'string') return;
            const parsed = JSON.parse(env.message);
            handleIncomingMessage(parsed);
            if (!closed) {
              setConnected(true);
              setTransport('cloud');
            }
          } catch {
            // Ignore non-JSON or keepalive frames
          }
        };
        cloudEs.onerror = () => {
          if (!closed && bc) {
            setTransport((prev) => (prev === 'cloud' ? 'cloud' : 'broadcast'));
            setConnected(true);
          }
        };
      } catch {
        if (!closed && bc) {
          setTransport('broadcast');
          setConnected(true);
        }
      }
    };

    if (!hasRelayApiRef.current) {
      startCloudRelay();
      return () => {
        closed = true;
        clearPeerPresence();
        if (cloudEs) cloudEs.close();
        if (bc) bc.close();
        bcRef.current = null;
      };
    }

    const streamUrl = `/api/relay/stream?loket=${encodeURIComponent(loketId)}&role=${encodeURIComponent(
      role,
    )}&visitorId=${encodeURIComponent(visitorId)}`;

    try {
      localEs = new EventSource(streamUrl);
      localEs.onopen = () => {
        if (!closed) {
          setConnected(true);
          setTransport('sse');
        }
      };
      localEs.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          handleIncomingMessage(parsed);
          if (!closed) {
            setConnected(true);
            setTransport('sse');
          }
        } catch {
          // Ignore malformed event
        }
      };
      localEs.onerror = () => {
        if (!hasRelayApiRef.current && localEs) {
          localEs.close();
          localEs = null;
          startCloudRelay();
        } else if (!closed && bc) {
          setTransport('broadcast');
          setConnected(true);
        }
      };
    } catch {
      hasRelayApiRef.current = false;
      startCloudRelay();
    }

    return () => {
      closed = true;
      clearPeerPresence();
      if (localEs) localEs.close();
      if (cloudEs) cloudEs.close();
      if (bc) bc.close();
      bcRef.current = null;
    };
  }, [
    loketId,
    roomId,
    role,
    visitorId,
    cloudTopic,
    applySnapshot,
    applyServerlessActionAsStaff,
    handlePresenceEvent,
    clearPeerPresence,
    publishCloud,
  ]);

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

      // Serverless cross-device Cloud SSE + BroadcastChannel mode
      if (role === 'staff') {
        const snap = applyServerlessActionAsStaff(fullPayload);
        return { ok: true, data: snap };
      }

      // Visitor sends action to Staff over Cloud SSE + BroadcastChannel
      if (fullPayload.type === 'VISITOR_JOIN_QUEUE') {
        pendingJoinRef.current = fullPayload;
      } else if (fullPayload.type === 'VISITOR_CANCEL_QUEUE') {
        pendingJoinRef.current = null;
      }

      const actionMsg = { type: 'ACTION', loketId, action: fullPayload, _cid: clientIdRef.current };
      bcRef.current?.postMessage(actionMsg);
      await publishCloud(actionMsg);
      return { ok: true };
    },
    [loketId, role, applySnapshot, applyServerlessActionAsStaff, publishCloud],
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
        _cid: clientIdRef.current,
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
      } else {
        publishCloud(msg);
      }
    },
    [loketId, role, publishCloud],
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
