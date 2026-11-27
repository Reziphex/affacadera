import { useEffect, useRef, useState } from 'react';
import { assetUrl } from '../data/templates';
import ConversationStage from './ConversationStage';

function messageSignature(msg) {
  return `${msg.id}:${msg.flag || 'none'}:${msg.correction || ''}`;
}

export default function VisitorChatDrawer({
  session,
  onUpdate,
  peerPresence = { status: 'idle', previewText: '' },
  onPresenceChange = null,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toastData, setToastData] = useState(null);

  const seenSetRef = useRef(null);
  const notifiedSetRef = useRef(null);
  const toastTimerRef = useRef(null);

  // Seed initial Stage 2 messages as already seen on first mount in Stages 3-5
  if (seenSetRef.current === null) {
    seenSetRef.current = new Set(session.messages.map(messageSignature));
    notifiedSetRef.current = new Set(session.messages.map(messageSignature));
  }

  useEffect(() => {
    const relevant = session.messages.filter(
      (msg) => msg.role === 'staff' || msg.flag === 'corrected',
    );

    if (isOpen) {
      session.messages.forEach((msg) => {
        const sig = messageSignature(msg);
        seenSetRef.current.add(sig);
        notifiedSetRef.current.add(sig);
      });
      setUnreadCount(0);
      setToastData(null);
      return;
    }

    const unseen = relevant.filter((msg) => !seenSetRef.current.has(messageSignature(msg)));
    setUnreadCount(unseen.length);

    const newlyArrived = unseen.filter(
      (msg) => !notifiedSetRef.current.has(messageSignature(msg)),
    );
    if (newlyArrived.length > 0) {
      newlyArrived.forEach((msg) => notifiedSetRef.current.add(messageSignature(msg)));
      const latest = newlyArrived[newlyArrived.length - 1];
      setToastData({
        id: latest.id,
        title:
          latest.flag === 'corrected'
            ? '📝 Penjelasan Ulang Petugas'
            : '💬 Pesan Baru dari Petugas',
        text: latest.flag === 'corrected' && latest.correction ? latest.correction : latest.text,
        tone: latest.flag === 'corrected' ? 'warn' : 'good',
      });

      try {
        navigator.vibrate?.(70);
      } catch {
        // Ignore on unsupported devices
      }

      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        setToastData(null);
      }, 6500);
    }
  }, [session.messages, isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  useEffect(
    () => () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const openFlagCount = session.messages.filter(
    (msg) => msg.flag === 'open' || msg.flag === 'corrected',
  ).length;

  const isStaffSpeaking = peerPresence?.status === 'speaking';
  const activeToast =
    !isOpen && isStaffSpeaking
      ? {
          id: 'live-speaking',
          title: '🎙️ Petugas sedang berbicara...',
          text: peerPresence.previewText || 'Ucapan sedang diubah langsung ke teks...',
          tone: 'speaking',
          isLive: true,
        }
      : !isOpen
        ? toastData
        : null;

  return (
    <>
      {activeToast && (
        <div
          className={`visitor-chat-toast tone-${activeToast.tone}`}
          role="status"
          aria-live="polite"
        >
          <button
            type="button"
            className="visitor-toast-main"
            onClick={() => setIsOpen(true)}
          >
            <img
              src={assetUrl('assets/characters/frog_02_scholar_guide.webp')}
              alt=""
              aria-hidden="true"
              className="visitor-toast-avatar"
            />
            <div className="visitor-toast-body">
              <div className="visitor-toast-title">{activeToast.title}</div>
              <div className="visitor-toast-text">{activeToast.text}</div>
              <div className="visitor-toast-cta">Ketuk untuk buka &amp; balas →</div>
            </div>
          </button>
          {!activeToast.isLive && (
            <button
              type="button"
              className="visitor-toast-close"
              aria-label="Tutup notifikasi pesan"
              onClick={() => setToastData(null)}
            >
              ✕
            </button>
          )}
        </div>
      )}

      {!isOpen && (
        <button
          type="button"
          className={`visitor-chat-fab ${
            unreadCount > 0 || isStaffSpeaking ? 'has-alert' : ''
          }`}
          aria-label={`Buka chat dengan petugas (${session.messages.length} pesan${
            unreadCount > 0 ? `, ${unreadCount} pesan baru` : ''
          })`}
          onClick={() => setIsOpen(true)}
        >
          <span className="visitor-fab-avatar-wrap">
            <img
              src={assetUrl('assets/characters/frog_02_scholar_guide.webp')}
              alt=""
              aria-hidden="true"
              className="visitor-fab-avatar"
            />
            {peerPresence?.status !== 'idle' && <span className="visitor-fab-live-dot" />}
          </span>
          <span className="visitor-fab-label">Chat Petugas</span>
          {unreadCount > 0 ? (
            <span className="visitor-fab-badge alert">{unreadCount} baru</span>
          ) : openFlagCount > 0 ? (
            <span className="visitor-fab-badge warn">! {openFlagCount}</span>
          ) : (
            <span className="visitor-fab-badge">{session.messages.length}</span>
          )}
        </button>
      )}

      {isOpen && (
        <div
          className="visitor-drawer-backdrop"
          role="presentation"
          onClick={() => setIsOpen(false)}
        >
          <section
            className="visitor-drawer-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Percakapan Dua Arah dengan Petugas"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="visitor-drawer-head">
              <div className="visitor-drawer-title-wrap">
                <img
                  src={assetUrl('assets/characters/frog_02_scholar_guide.webp')}
                  alt=""
                  aria-hidden="true"
                  className="visitor-drawer-frog"
                />
                <div>
                  <strong>Chat Dua Arah · Tahap {session.step}/5</strong>
                  <span>Tetap bisa bertanya kapan saja selama pemeriksaan dokumen</span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-soft"
                onClick={() => setIsOpen(false)}
              >
                Tutup ✕
              </button>
            </div>

            <div className="visitor-drawer-body">
              <ConversationStage
                session={session}
                onUpdate={onUpdate}
                fixedRole="visitor"
                compactSplit
                peerPresence={peerPresence}
                onPresenceChange={onPresenceChange}
              />
            </div>
          </section>
        </div>
      )}
    </>
  );
}
