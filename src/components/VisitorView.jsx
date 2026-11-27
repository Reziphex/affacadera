import { useEffect, useState } from 'react';
import {
  COMM_PREFS,
  SERVICE_STEPS,
  TEMPLATES,
  assetUrl,
  validateGate,
} from '../data/templates';
import {
  FishingPondMotion,
  ThankYouOjigiMotion,
  WelcomeScanMotion,
} from './FrogMotionGraphics';
import ConversationStage from './ConversationStage';
import DocumentCheckStage from './DocumentCheckStage';
import TeachBackStage from './TeachBackStage';
import SummaryStage from './SummaryStage';
import VisitorChatDrawer from './VisitorChatDrawer';

export default function VisitorView({
  loketId,
  visitorId,
  sync,
  printLayout,
  onChangePrintLayout,
  noticeText,
  onRequestAction,
}) {
  const [phase, setPhase] = useState('welcome'); // 'welcome' | 'waiting' | 'ended'
  const [preferredMode, setPreferredMode] = useState('stt');
  const [consent, setConsent] = useState(false);

  const isMySessionActive = Boolean(
    sync.activeSession && sync.activeSession.visitorId === visitorId,
  );
  const isInQueue = sync.queue.some((q) => q.visitorId === visitorId);

  // Automatically trigger Japanese ojigi thank-you motion when Staff ends session
  useEffect(() => {
    if (sync.endedNoticeRevision > 0) {
      setPhase('ended');
      setConsent(false);
      setPreferredMode('stt');
    }
  }, [sync.endedNoticeRevision]);

  // If Staff already accepted us into active session, ensure phase isn't stuck on 'ended'
  useEffect(() => {
    if (isMySessionActive) {
      setPhase('waiting');
    }
  }, [isMySessionActive]);

  async function handleJoinQueue() {
    await sync.joinQueue({
      preferredMode,
      consent: preferredMode === 'bisindo' ? false : consent,
      label: `Pengunjung (${visitorId.slice(-4).toUpperCase()})`,
    });
    setPhase('waiting');
  }

  async function handleCancelQueue() {
    await sync.cancelQueue();
    setPhase('welcome');
  }

  // 1. End-of-Session Japanese Bow Animation
  if (phase === 'ended' && !isMySessionActive) {
    return (
      <section className="bento-card stack" aria-label="Sesi diakhiri oleh petugas">
        <ThankYouOjigiMotion
          restartLabel="Siap untuk Pengunjung Berikutnya"
          onRestart={() => setPhase('welcome')}
        />
      </section>
    );
  }

  // 2. Active Synchronized Dual-Device Session (Controlled with Staff)
  if (isMySessionActive) {
    const session = sync.activeSession;
    const template =
      TEMPLATES.find((t) => t.id === session.templateId) || TEMPLATES[0];
    const stepObj =
      SERVICE_STEPS.find((s) => s.id === session.step) || SERVICE_STEPS[1];
    const summaryError = validateGate(session, 5);

    return (
      <div className={`stack ${session.step >= 3 ? 'visitor-has-fab' : ''}`}>
        <section className="bento-card" style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <span className="badge good">● Terhubung dengan Petugas {loketId}</span>
              <div style={{ fontWeight: 850, fontSize: '0.96rem', marginTop: 4 }}>
                Tahap {session.step}/5: {stepObj.title}
              </div>
            </div>
            <span className="badge">{template.title}</span>
          </div>
        </section>

        <section className="bento-card stack">
          {session.step === 1 && (
            <div className="stack">
              {session.mode === 'bisindo' ? (
                <div className="bisindo-box">
                  <img
                    src={assetUrl('assets/illustrations/bisindo_support.webp')}
                    alt="Pendamping BISINDO"
                  />
                  <div>
                    <strong>Permintaan Pendamping BISINDO Diteruskan</strong>
                    <p style={{ fontSize: '0.84rem', marginTop: 3 }}>
                      Petugas loket telah menerima permintaan dukungan BISINDO Anda. Jika ingin
                      berkomunikasi lewat teks sambil menunggu, ketuk tombol di bawah.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="notice good">
                  <span>
                    Petugas sedang meninjau template layanan. Sesi chat akan segera masuk ke layar
                    percakapan.
                  </span>
                </div>
              )}
              {session.mode === 'bisindo' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() =>
                    sync.updateSharedSession((old) => ({
                      ...old,
                      mode: 'stt',
                      consent: true,
                      step: 2,
                    }))
                  }
                >
                  Lanjut via Teks Bahasa Indonesia →
                </button>
              )}
            </div>
          )}

          {session.step === 2 && (
            <ConversationStage
              session={session}
              onUpdate={sync.updateSharedSession}
              fixedRole="visitor"
              peerPresence={sync.peerPresence}
              onPresenceChange={sync.sendPresence}
            />
          )}

          {session.step === 3 && (
            <DocumentCheckStage
              session={session}
              template={template}
              onUpdate={sync.updateSharedSession}
              viewerRole="visitor"
            />
          )}

          {session.step === 4 && (
            <TeachBackStage
              session={session}
              template={template}
              onUpdate={sync.updateSharedSession}
              viewerRole="visitor"
            />
          )}

          {session.step === 5 && (
            <SummaryStage
              session={session}
              template={template}
              summaryError={summaryError}
              printLayout={printLayout}
              onChangePrintLayout={onChangePrintLayout}
              noticeText={noticeText}
              onRequestAction={onRequestAction}
              viewerRole="visitor"
            />
          )}

          <div className="notice" style={{ marginTop: 6 }}>
            <span style={{ fontSize: '0.8rem' }}>
              Petugas loket akan menavigasi tahapan dan mengakhiri sesi setelah keperluan Anda
              selesai.
            </span>
          </div>
        </section>

        {session.step >= 3 && (
          <VisitorChatDrawer
            session={session}
            onUpdate={sync.updateSharedSession}
            peerPresence={sync.peerPresence}
            onPresenceChange={sync.sendPresence}
          />
        )}
      </div>
    );
  }

  // 3. Waiting in Queue (Fishing Pond Animation)
  if (phase === 'waiting' || isInQueue) {
    return (
      <section className="bento-card stack" aria-label="Menunggu konfirmasi petugas">
        <FishingPondMotion
          title="Menunggu Petugas Loket Menerima Sesi..."
          subtitle={`Permintaan Anda sudah masuk ke ${loketId}. Ruang chat akan terbuka otomatis begitu petugas mengklik Terima.`}
        />
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button type="button" className="btn btn-soft" onClick={handleCancelQueue}>
            Batalkan &amp; Kembali
          </button>
        </div>
      </section>
    );
  }

  // 4. Initial Scan QR Greeting ("Selamat datang...")
  const canJoin = preferredMode === 'bisindo' || consent;

  return (
    <section className="bento-card stack" aria-label="Sambutan Pengunjung Loket">
      <WelcomeScanMotion loketId={loketId} />

      <fieldset className="mt-12">
        <legend>Pilih Cara Komunikasi yang Anda Inginkan</legend>
        <div className="stack">
          {COMM_PREFS.map((pref) => (
            <label
              key={pref.id}
              className={`choice-card ${preferredMode === pref.id ? 'selected' : ''}`}
            >
              <input
                type="radio"
                name="visitor-comm-pref"
                value={pref.id}
                checked={preferredMode === pref.id}
                onChange={() => setPreferredMode(pref.id)}
              />
              <span>
                <strong>{pref.title}</strong>
                <p>{pref.desc}</p>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {preferredMode === 'bisindo' ? (
        <div className="bisindo-box">
          <img
            src={assetUrl('assets/illustrations/bisindo_support.webp')}
            alt="Dukungan BISINDO"
          />
          <div>
            <strong>Dukungan BISINDO / Juru Bahasa Isyarat</strong>
            <p style={{ fontSize: '0.82rem', marginTop: 2 }}>
              Ketuk tombol di bawah untuk memberi tahu petugas di loket agar menghubungkan Anda
              dengan pendamping BISINDO yang tersedia.
            </p>
          </div>
        </div>
      ) : (
        <label className="choice-card" htmlFor="visitor-qr-consent">
          <input
            id="visitor-qr-consent"
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <span>
            <strong>Saya Setuju Menggunakan Komunikasi Teks Sementara</strong>
            <p>
              Percakapan tidak direkam permanen dan langsung terhapus saat petugas mengakhiri sesi.
            </p>
          </span>
        </label>
      )}

      <button
        type="button"
        className="btn btn-primary"
        disabled={!canJoin}
        onClick={handleJoinQueue}
      >
        {preferredMode === 'bisindo'
          ? 'Panggil Pendamping BISINDO di Loket →'
          : 'Hubungkan ke Petugas Loket →'}
      </button>
    </section>
  );
}
