import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  DAILY_QUICK_REPLIES,
  STAFF_PRESETS,
  assetUrl,
  getVisitorQuickReplies,
  invalidateTeach,
} from '../data/templates';
import { useSpeechToText } from '../hooks/useSpeechToText';
import ReadTogetherModal from './ReadTogetherModal';
import { DolphinPeekHeader } from './FrogMotionGraphics';

export default function ConversationStage({
  session,
  onUpdate,
  variant = 'service',
  presetSample = '',
  fixedRole = null, // 'staff' | 'visitor' | null
  peerPresence = { status: 'idle', previewText: '' },
  onPresenceChange = null,
  compactSplit = false,
}) {
  const isDaily = variant === 'daily';
  const staffLabel = isDaily ? 'Lawan Bicara' : 'Petugas';
  const visitorLabel = isDaily ? 'Saya' : 'Pengunjung';
  const quickReplies = isDaily ? DAILY_QUICK_REPLIES : getVisitorQuickReplies(session.step);
  const autoSendId = useId();

  const [activeTab, setActiveTab] = useState(fixedRole || 'staff');
  const [staffDraft, setStaffDraft] = useState('');
  const [visitorDraft, setVisitorDraft] = useState('');
  const [autoSendSpeech, setAutoSendSpeech] = useState(true);
  const [showPresets, setShowPresets] = useState(false);
  const [corrections, setCorrections] = useState({});
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [readTogetherMsg, setReadTogetherMsg] = useState(null);
  const [noiseFallbackActive, setNoiseFallbackActive] = useState(false);

  const effectiveRole = fixedRole || activeTab;

  const logRef = useRef(null);
  const nextIdRef = useRef(session.messages.length + 1);
  const autoSendRef = useRef(autoSendSpeech);
  const typingIdleTimerRef = useRef(null);
  const wasListeningRef = useRef(false);

  useEffect(() => {
    autoSendRef.current = autoSendSpeech;
  }, [autoSendSpeech]);

  useEffect(() => {
    if (session.messages.length >= nextIdRef.current) {
      nextIdRef.current = session.messages.length + 1;
    }
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [session.messages.length, peerPresence?.status, peerPresence?.previewText]);

  const stopTypingTimer = useCallback(() => {
    if (typingIdleTimerRef.current) {
      window.clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }
  }, []);

  const notifyTyping = useCallback(
    (nextText) => {
      if (!onPresenceChange) return;
      stopTypingTimer();
      if (!nextText.trim()) {
        onPresenceChange('idle', '');
        return;
      }
      onPresenceChange('typing', '');
      typingIdleTimerRef.current = window.setTimeout(() => {
        onPresenceChange('idle', '');
      }, 2000);
    },
    [onPresenceChange, stopTypingTimer],
  );

  useEffect(() => () => stopTypingTimer(), [stopTypingTimer]);

  const appendMessage = useCallback(
    (role, rawText, source = 'typed') => {
      const clean = rawText.trim();
      if (!clean) return;
      stopTypingTimer();
      onPresenceChange?.('idle', '');
      onUpdate((old) => {
        const id = `${Date.now()}-${old.messages.length + 1}`;
        return invalidateTeach(old, {
          messages: [...old.messages, { id, role, text: clean, flag: 'none', source }],
        });
      });
    },
    [onUpdate, onPresenceChange, stopTypingTimer],
  );

  const handleFinalSpeech = useCallback(
    (transcript) => {
      if (autoSendRef.current) {
        appendMessage('staff', transcript, 'stt-live');
      } else {
        setStaffDraft((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
      }
    },
    [appendMessage],
  );

  const handleSpeechFallback = useCallback(() => {
    setShowPresets(true);
  }, []);

  const stt = useSpeechToText({
    onFinalSegment: handleFinalSpeech,
    onErrorFallback: handleSpeechFallback,
  });

  useEffect(() => {
    if (effectiveRole !== 'staff' || session.mode === 'typed') {
      stt.stopListening(true);
    }
  }, [effectiveRole, session.mode, stt.stopListening]);

  useEffect(() => {
    if (effectiveRole !== 'staff') return;
    if (stt.listening) {
      wasListeningRef.current = true;
      onPresenceChange?.('speaking', stt.interimText || '');
    } else if (wasListeningRef.current) {
      wasListeningRef.current = false;
      onPresenceChange?.('idle', '');
    }
  }, [effectiveRole, stt.listening, stt.interimText, onPresenceChange]);

  function handleNoiseFallback() {
    stt.stopListening(true);
    setNoiseFallbackActive(true);
    onPresenceChange?.('idle', '');
    onUpdate((old) => invalidateTeach(old, { mode: 'typed' }));
  }

  function handleFlag(id, action) {
    if (action === 'corrected') {
      stopTypingTimer();
      onPresenceChange?.('idle', '');
    }
    onUpdate((old) => {
      const messages = old.messages.map((msg) => {
        if (msg.id !== id) return msg;
        if (action === 'open' && (msg.flag === 'none' || msg.flag === 'resolved')) {
          return { ...msg, flag: 'open', correction: '' };
        }
        if (action === 'corrected' && msg.flag === 'open' && corrections[id]?.trim()) {
          return { ...msg, flag: 'corrected', correction: corrections[id].trim() };
        }
        if (action === 'resolved' && msg.flag === 'corrected') {
          return { ...msg, flag: 'resolved' };
        }
        return msg;
      });
      return invalidateTeach(old, { messages });
    });
    if (action === 'corrected') {
      setCorrections((prev) => ({ ...prev, [id]: '' }));
    }
  }

  const presetList =
    isDaily && presetSample ? [presetSample, ...STAFF_PRESETS.slice(0, 1)] : STAFF_PRESETS;
  const canUseMic = session.mode !== 'typed';
  const openFlagsCount = session.messages.filter(
    (msg) => msg.flag === 'open' || msg.flag === 'corrected',
  ).length;
  const showPeerPresence =
    peerPresence?.status === 'speaking' || peerPresence?.status === 'typing';
  const peerIsStaff = fixedRole === 'visitor';
  const peerFrogAvatar = peerIsStaff
    ? assetUrl('assets/characters/frog_02_scholar_guide.webp')
    : assetUrl('assets/characters/frog_welcome.webp');
  const peerStatusText =
    peerPresence?.status === 'speaking'
      ? `${staffLabel} sedang berbicara...`
      : peerIsStaff
        ? `${staffLabel} sedang mengetik...`
        : `${visitorLabel} sedang mengetik...`;

  return (
    <div className={`conv-layout ${compactSplit ? 'compact-split' : ''}`}>
      {!isDaily && (
        <>
          {!compactSplit && (
            <DolphinPeekHeader
              subtitle={
                fixedRole === 'visitor'
                  ? 'Affacadera menerjemahkan ucapan petugas ke teks secara langsung!'
                  : 'Tekan Bicara Live atau ketik pesan singkat untuk pengunjung.'
              }
            />
          )}

          <div className="stage-head" style={{ marginBottom: 0 }}>
            <div>
              <h2>{compactSplit ? 'Percakapan Dua Arah' : '2. Percakapan Dua Arah'}</h2>
              {!compactSplit && (
                <p>
                  {fixedRole === 'visitor'
                    ? 'Baca teks ucapan petugas secara langsung. Ketuk "Belum Jelas" bila perlu diulang.'
                    : 'Tekan mic untuk mengubah ucapan langsung ke layar pengunjung, atau ketik pesan.'}
                </p>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {openFlagsCount > 0 && (
                <span className="badge warn">{openFlagsCount} perlu klarifikasi</span>
              )}
              <span className="badge good">{session.messages.length} pesan</span>
            </div>
          </div>
        </>
      )}

      <div
        ref={logRef}
        className="chat-log"
        role="log"
        aria-live="polite"
        aria-label={`Riwayat percakapan ${staffLabel} dan ${visitorLabel}`}
      >
        {session.messages.length === 0 ? (
          <div className="chat-empty">
            <img
              src={assetUrl('assets/characters/frog_04_curious_butterfly.webp')}
              alt=""
              aria-hidden="true"
            />
            <strong>Ruang percakapan siap</strong>
            <span>
              {fixedRole === 'visitor'
                ? 'Menunggu petugas mengirim pesan pertama, atau Anda dapat menyapa lebih dulu di bawah.'
                : 'Tekan "Bicara Live (id-ID)" atau ketik pesan untuk memulai percakapan dengan pengunjung.'}
            </span>
          </div>
        ) : (
          session.messages.map((msg, idx) => {
            const isOpen = msg.flag === 'open' || msg.flag === 'corrected';
            const isStaff = msg.role === 'staff';
            const label = isStaff ? staffLabel.toUpperCase() : visitorLabel.toUpperCase();
            const avatar = isStaff
              ? assetUrl('assets/characters/frog_02_scholar_guide.webp')
              : assetUrl('assets/characters/frog_welcome.webp');

            const sourceTag =
              msg.source === 'stt-live'
                ? 'Suara Live id-ID'
                : msg.source === 'stt-sim'
                  ? 'Simulasi STT'
                  : 'Ketik';

            return (
              <div
                key={msg.id}
                className={`chat-bubble-wrap ${msg.role} ${isOpen ? 'flagged' : ''}`}
              >
                <span
                  aria-hidden="true"
                  className={`role-monogram ${isStaff ? 'staff' : 'visitor'}`}
                >
                  {isStaff ? 'PTG' : 'PGJ'}
                </span>
                <article className="bubble">
                  <div className="bubble-head">
                    <span className="speaker-name">{label}</span>
                    <span className="badge">{sourceTag}</span>
                  </div>

                  {editingMsgId === msg.id ? (
                    <div className="stack" style={{ marginTop: 6, marginBottom: 6 }}>
                      <textarea
                        rows={2}
                        aria-label="Edit teks pesan petugas"
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                      />
                      <div className="bubble-actions">
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={!editingText.trim()}
                          onClick={() => {
                            const cleanEdit = editingText.trim();
                            if (cleanEdit) {
                              onUpdate((old) =>
                                invalidateTeach(old, {
                                  messages: old.messages.map((m) =>
                                    m.id === msg.id ? { ...m, text: cleanEdit } : m,
                                  ),
                                }),
                              );
                            }
                            setEditingMsgId(null);
                            setEditingText('');
                          }}
                        >
                          Simpan Koreksi
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-soft"
                          onClick={() => {
                            setEditingMsgId(null);
                            setEditingText('');
                          }}
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="bubble-text">{msg.text}</p>
                  )}

                  {isOpen && (
                    <span className="badge warn">
                      {isDaily ? 'PERLU PENJELASAN ULANG' : 'PERLU KLARIFIKASI'}
                    </span>
                  )}

                  {msg.correction && (
                    <div className="correction-box">
                      <strong>Penjelasan ulang {staffLabel}:</strong>
                      <p>{msg.correction}</p>
                    </div>
                  )}

                  {msg.flag === 'resolved' && <span className="badge good">SUDAH JELAS</span>}

                  <div className="bubble-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-soft"
                      onClick={() => setReadTogetherMsg(msg)}
                    >
                      Perbesar Teks
                    </button>

                    {effectiveRole === 'staff' && isStaff && editingMsgId !== msg.id && (
                      <button
                        type="button"
                        className="btn btn-sm btn-soft"
                        onClick={() => {
                          setEditingMsgId(msg.id);
                          setEditingText(msg.text);
                        }}
                      >
                        Edit Teks
                      </button>
                    )}

                    {!isOpen && (
                      <button
                        type="button"
                        className="btn btn-sm btn-soft"
                        aria-label={`Tandai belum jelas pesan ${idx + 1} dari ${label}`}
                        onClick={() => handleFlag(msg.id, 'open')}
                      >
                        <img
                          src={assetUrl('assets/svg-icons/flag-unclear.svg')}
                          alt=""
                          aria-hidden="true"
                          className="btn-icon"
                        />
                        <span>Belum Jelas</span>
                      </button>
                    )}
                  </div>

                  {msg.flag === 'open' && fixedRole !== 'visitor' && (
                    <div className="stack mt-12">
                      <div className="mascot-recovery-row">
                        <img
                          src={assetUrl('assets/characters/frog_03_tired_backache.webp')}
                          alt=""
                          aria-hidden="true"
                        />
                        <div style={{ fontSize: '0.82rem' }}>
                          <strong>Klarifikasi Diperlukan</strong>
                          <p style={{ color: 'var(--ink-secondary)' }}>
                            Tulis ulang kalimat lebih singkat agar langsung terbaca di layar
                            pengunjung.
                          </p>
                        </div>
                      </div>
                      <label className="field-label" htmlFor={`corr-${msg.id}`}>
                        Penjelasan ulang dari {staffLabel}
                      </label>
                      <textarea
                        id={`corr-${msg.id}`}
                        rows={2}
                        value={corrections[msg.id] || ''}
                        placeholder="Tulis penjelasan ulang yang lebih jelas..."
                        onChange={(e) =>
                          setCorrections((prev) => ({ ...prev, [msg.id]: e.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={!corrections[msg.id]?.trim()}
                        onClick={() => handleFlag(msg.id, 'corrected')}
                      >
                        Kirim Penjelasan Ulang
                      </button>
                    </div>
                  )}

                  {msg.flag === 'open' && fixedRole === 'visitor' && (
                    <div className="mascot-recovery-row">
                      <img
                        src={assetUrl('assets/characters/frog_03_tired_backache.webp')}
                        alt=""
                        aria-hidden="true"
                      />
                      <span style={{ fontSize: '0.82rem' }}>
                        Menunggu petugas mengirimkan penjelasan ulang yang lebih jelas...
                      </span>
                    </div>
                  )}

                  {msg.flag === 'corrected' && fixedRole !== 'staff' && (
                    <button
                      type="button"
                      className="btn btn-sm btn-mint"
                      onClick={() => handleFlag(msg.id, 'resolved')}
                    >
                      ✓ Sudah Jelas ({visitorLabel})
                    </button>
                  )}

                  {msg.flag === 'corrected' && fixedRole === 'staff' && (
                    <span className="badge warn">Menunggu konfirmasi "Sudah Jelas" dari Pengunjung</span>
                  )}
                </article>
              </div>
            );
          })
        )}

        {showPeerPresence && (
          <div
            className={`presence-live-row ${peerPresence.status} ${peerIsStaff ? 'peer-staff' : 'peer-visitor'}`}
            role="status"
            aria-live="polite"
          >
            <span
              aria-hidden="true"
              className={`role-monogram ${peerIsStaff ? 'staff' : 'visitor'}`}
            >
              {peerIsStaff ? 'PTG' : 'PGJ'}
            </span>
            <div className="presence-body">
              <div className="presence-head">
                <span className="presence-label">{peerStatusText}</span>
                <span className="presence-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              </div>
              {peerPresence.previewText && (
                <p className="presence-preview-text">"{peerPresence.previewText}…"</p>
              )}
            </div>
          </div>
        )}
      </div>

      {effectiveRole === 'staff' && (stt.listening || stt.initializing || stt.transcribing) && (
        <div className="live-caption-bar" role="status" aria-live="polite">
          <div className="live-caption-head" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span className="pulse-dot" aria-hidden="true" />
              <span>
                {stt.initializing
                  ? 'MEMINTA IZIN MIKROFON...'
                  : stt.engineMode === 'whisper'
                    ? stt.modelProgress !== null && stt.modelProgress < 100
                      ? `MENYIAPKAN SUARA LOKAL (${stt.modelProgress}%) · SILAKAN MULAI BICARA`
                      : 'MIC LOKAL AKTIF (id-ID) · SILAKAN BICARA'
                    : stt.speechActive
                      ? 'SUARA TERDETEKSI (id-ID)...'
                      : 'MENDENGARKAN BAHASA INDONESIA (id-ID)... SILAKAN BICARA'}
              </span>
            </span>

            {stt.engineMode === 'whisper' && (
              <span className="mic-meter-pill" aria-label={`Level suara ${stt.micLevel} persen`}>
                <span>Suara</span>
                <span className="mic-meter-track">
                  <span
                    className="mic-meter-fill"
                    style={{ width: `${Math.max(6, stt.micLevel)}%` }}
                  />
                </span>
              </span>
            )}
          </div>

          <p style={{ fontSize: '0.96rem', fontWeight: 700, margin: '2px 0' }}>
            {stt.interimText ||
              (stt.engineMode === 'whisper'
                ? stt.speechActive
                  ? 'Mendengarkan ucapan Anda... (berhenti sejenak untuk kirim otomatis)'
                  : 'Silakan bicara di dekat mikrofon...'
                : 'Menunggu suara masuk...')}
          </p>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 4 }}>
            {(stt.interimText || stt.engineMode === 'whisper') && !stt.transcribing && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => stt.commitCurrentUtterance()}
              >
                ✓ Selesai Bicara &amp; Kirim
              </button>
            )}

            {stt.engineMode === 'native' && stt.nativeStalled && (
              <button
                type="button"
                className="btn btn-sm btn-soft"
                onClick={() => stt.switchToFallbackEngine()}
              >
                Suara belum muncul? Aktifkan Mode Mic Lokal →
              </button>
            )}
          </div>
        </div>
      )}

      {effectiveRole === 'staff' && (stt.error || noiseFallbackActive) && (
        <div className="mascot-recovery-row" role={stt.error ? 'alert' : 'status'}>
          <img
            src={assetUrl('assets/characters/frog_03_tired_backache.webp')}
            alt=""
            aria-hidden="true"
          />
          <div style={{ flex: 1, fontSize: '0.84rem' }}>
            <strong>{stt.error ? 'Mic Perlu Penyesuaian' : 'Mode Ketik Penuh Aktif'}</strong>
            <p>
              {stt.error ||
                'Loket bising atau mic dinonaktifkan. Anda dapat langsung mengetik atau memilih Contoh Ucapan.'}
            </p>
          </div>
          {stt.error && (
            <button type="button" className="btn btn-sm btn-soft" onClick={stt.clearError}>
              Tutup
            </button>
          )}
        </div>
      )}

      {/* Composer Card */}
      <div className="composer-card">
        {!fixedRole && (
          <div className="role-switch" role="tablist" aria-label="Pilih giliran pengirim">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'staff'}
              className={`role-tab ${activeTab === 'staff' ? 'active-staff' : ''}`}
              onClick={() => setActiveTab('staff')}
            >
              <span>🎙️ {staffLabel}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'visitor'}
              className={`role-tab ${activeTab === 'visitor' ? 'active-visitor' : ''}`}
              onClick={() => setActiveTab('visitor')}
            >
              <span>✍️ {visitorLabel}</span>
            </button>
          </div>
        )}

        {effectiveRole === 'staff' ? (
          <>
            {canUseMic && (
              <>
                <div className="mic-row">
                  <button
                    type="button"
                    className={`btn mic-btn-main ${stt.listening ? 'btn-danger' : 'btn-primary'}`}
                    onClick={() => (stt.listening ? stt.stopListening(false) : stt.startListening())}
                  >
                    <img
                      src={assetUrl('assets/svg-icons/stt-mic.svg')}
                      alt=""
                      aria-hidden="true"
                      className="btn-icon"
                      style={{ filter: 'brightness(0) invert(1)' }}
                    />
                    <span>{stt.listening ? 'Hentikan Mic' : 'Bicara Live (id-ID)'}</span>
                  </button>

                  <label className="auto-send-toggle" htmlFor={autoSendId}>
                    <input
                      id={autoSendId}
                      type="checkbox"
                      checked={autoSendSpeech}
                      onChange={(e) => setAutoSendSpeech(e.target.checked)}
                    />
                    <span>Auto-kirim</span>
                  </label>

                  <button
                    type="button"
                    className="btn btn-sm btn-soft"
                    onClick={() => setShowPresets((v) => !v)}
                  >
                    {showPresets ? 'Tutup Contoh' : '+ Contoh Ucapan'}
                  </button>

                  <button type="button" className="btn btn-sm btn-soft" onClick={handleNoiseFallback}>
                    Bising / Ketik
                  </button>
                </div>

                <div className="mic-device-bar">
                  <label className="mic-device-picker" htmlFor="mic-device-select">
                    <span className="mic-device-label">Perangkat Input:</span>
                    <select
                      id="mic-device-select"
                      value={stt.selectedDeviceId}
                      onFocus={() => stt.refreshDevices(false)}
                      onChange={(e) => stt.selectAudioDevice(e.target.value)}
                    >
                      <option value="">Default Sistem (Otomatis)</option>
                      {stt.audioDevices
                        .filter((d) => d.deviceId && d.deviceId !== 'default')
                        .map((dev) => (
                          <option key={dev.deviceId} value={dev.deviceId}>
                            {dev.label}
                          </option>
                        ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-soft mic-refresh-btn"
                    title="Muat ulang daftar mikrofon"
                    onClick={() => stt.refreshDevices(true)}
                  >
                    ↻ Muat Daftar Mic
                  </button>
                </div>
              </>
            )}

            {(!canUseMic || showPresets) && (
              <div className="chip-scroll" aria-label="Contoh ucapan simulasi petugas">
                {presetList.map((text) => (
                  <button
                    key={text}
                    type="button"
                    className="quick-chip"
                    onClick={() => appendMessage('staff', text, 'stt-sim')}
                  >
                    + Kirim: {text.slice(0, 44)}…
                  </button>
                ))}
              </div>
            )}

            <div className="composer-input-row">
              <textarea
                aria-label={`Ketik pesan ${staffLabel}`}
                rows={2}
                value={staffDraft}
                placeholder={`Ketik ucapan ${staffLabel.toLowerCase()} atau bicara via mic...`}
                onChange={(e) => {
                  const val = e.target.value;
                  setStaffDraft(val);
                  notifyTyping(val);
                }}
                onBlur={() => {
                  stopTypingTimer();
                  onPresenceChange?.('idle', '');
                }}
              />
              <button
                type="button"
                className="btn btn-primary"
                disabled={!staffDraft.trim() && !stt.interimText.trim()}
                onClick={() => {
                  if (staffDraft.trim()) {
                    appendMessage('staff', staffDraft, 'typed');
                    setStaffDraft('');
                  } else if (stt.interimText.trim()) {
                    stt.commitCurrentUtterance();
                  }
                }}
              >
                Kirim
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="chip-scroll" aria-label={`Balasan cepat ${visitorLabel}`}>
              {quickReplies.map((text) => (
                <div key={text} className="quick-chip-pair">
                  <button
                    type="button"
                    className="quick-chip-fill"
                    title="Ketuk untuk edit di kotak pesan"
                    onClick={() => setVisitorDraft(text)}
                  >
                    {text}
                  </button>
                  <button
                    type="button"
                    className="quick-chip-send"
                    title="Kirim langsung 1-ketuk"
                    aria-label={`Kirim langsung: ${text}`}
                    onClick={() => appendMessage('visitor', text, 'typed')}
                  >
                    ⚡
                  </button>
                </div>
              ))}
            </div>

            <div className="composer-input-row">
              <textarea
                aria-label={`Ketik balasan ${visitorLabel}`}
                rows={2}
                value={visitorDraft}
                placeholder="Ketik balasan Anda atau ketuk ⚡ pada saran cepat..."
                onChange={(e) => {
                  const val = e.target.value;
                  setVisitorDraft(val);
                  notifyTyping(val);
                }}
                onBlur={() => {
                  stopTypingTimer();
                  onPresenceChange?.('idle', '');
                }}
              />
              <button
                type="button"
                className="btn btn-mint"
                disabled={!visitorDraft.trim()}
                onClick={() => {
                  appendMessage('visitor', visitorDraft, 'typed');
                  setVisitorDraft('');
                }}
              >
                Balas
              </button>
            </div>
          </>
        )}
      </div>

      <ReadTogetherModal message={readTogetherMsg} onClose={() => setReadTogetherMsg(null)} />
    </div>
  );
}
