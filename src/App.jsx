import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  SERVICE_STEPS,
  SIMULATION_BANNER,
  TEMPLATES,
  assetUrl,
  buildSummaryText,
  localDateKey,
  validateGate,
} from './data/templates';
import { useLoketSync } from './hooks/useLoketSync';
import HeaderBar from './components/HeaderBar';
import StaffLobby from './components/StaffLobby';
import ServiceStepper from './components/ServiceStepper';
import TemplateStage from './components/TemplateStage';
import ConversationStage from './components/ConversationStage';
import DocumentCheckStage from './components/DocumentCheckStage';
import TeachBackStage from './components/TeachBackStage';
import SummaryStage, { SummaryCard } from './components/SummaryStage';
import VisitorView from './components/VisitorView';
import PermissionModal from './components/PermissionModal';
import { FishingPondMotion } from './components/FrogMotionGraphics';
import { downloadSummaryPdf } from './utils/pdfSummary';

function downloadTextFile(text, filename) {
  const blob = new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1500);
}

function getOrCreateVisitorId() {
  try {
    const existing = window.sessionStorage.getItem('affacadera_visitor_id');
    if (existing) return existing;
    const id = `vis-${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem('affacadera_visitor_id', id);
    return id;
  } catch {
    return `vis-${Math.random().toString(36).slice(2, 8)}`;
  }
}

function getOrCreateStaffRoomId(queryRoom) {
  const cleanQuery = String(queryRoom || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 24);
  if (cleanQuery) return cleanQuery;
  try {
    const existing = window.sessionStorage.getItem('affacadera_room_id');
    if (existing) return existing;
    const id = `r${Math.random().toString(36).slice(2, 9)}`;
    window.sessionStorage.setItem('affacadera_room_id', id);
    return id;
  } catch {
    return `r${Math.random().toString(36).slice(2, 9)}`;
  }
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const queryLoket = params.get('loket');
  const queryRoom = params.get('room');
  const role = queryLoket ? 'visitor' : 'staff';
  const loketId = (queryLoket || 'LOKET-01').trim() || 'LOKET-01';
  const [roomId] = useState(() =>
    role === 'visitor'
      ? String(queryRoom || 'demo')
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '')
          .slice(0, 24) || 'demo'
      : getOrCreateStaffRoomId(queryRoom),
  );

  const [visitorId] = useState(getOrCreateVisitorId);
  const [booting, setBooting] = useState(true);
  const [lobbyTemplateId, setLobbyTemplateId] = useState('pangan-kesehatan');
  const [textSize, setTextSize] = useState('normal');
  const [contrast, setContrast] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [noticeText, setNoticeText] = useState('');
  const [showGateAlert, setShowGateAlert] = useState(false);
  const [printLayout, setPrintLayout] = useState('a4');
  const [printReady, setPrintReady] = useState(false);
  const [mobileStaffPane, setMobileStaffPane] = useState('stage');
  const [sceneOverride, setSceneOverride] = useState(null);
  const [, setDateTick] = useState(() => localDateKey());

  const sync = useLoketSync({ loketId, roomId, role, visitorId });
  const activeSession = sync.activeSession;
  const step = activeSession?.step || 1;
  const autoSceneSlot =
    role === 'staff' ? (activeSession && step >= 3 ? 2 : 1) : activeSession ? 2 : 1;
  const sceneSlot = sceneOverride || autoSceneSlot;
  const template =
    TEMPLATES.find((item) => item.id === (activeSession?.templateId || lobbyTemplateId)) ||
    TEMPLATES[0];

  // Brief fishing pond boot animation (900ms, skippable)
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setBooting(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setBooting(false), 900);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.text = textSize;
    document.documentElement.dataset.contrast = String(contrast);
    document.documentElement.dataset.scene = `${role}-${sceneSlot}`;
  }, [textSize, contrast, role, sceneSlot]);

  useEffect(() => {
    const refreshDate = () => setDateTick(localDateKey());
    const timer = window.setInterval(refreshDate, 30000);
    const stopPrinting = () => setPrintReady(false);
    window.addEventListener('focus', refreshDate);
    window.addEventListener('afterprint', stopPrinting);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshDate);
      window.removeEventListener('afterprint', stopPrinting);
    };
  }, []);

  const gateError = activeSession ? validateGate(activeSession, step) : '';
  const summaryError = activeSession ? validateGate(activeSession, 5) : '';
  const checkedDocsCount = activeSession
    ? template.documents.filter((_, i) => Boolean(activeSession.docs?.[i])).length
    : 0;
  const openFlagsCount = activeSession
    ? activeSession.messages.filter(
        (item) => item.flag === 'open' || item.flag === 'corrected',
      ).length
    : 0;
  const currentStepObj = SERVICE_STEPS.find((item) => item.id === step) || SERVICE_STEPS[0];
  const isStaffSplit = role === 'staff' && Boolean(activeSession) && step >= 3;

  useEffect(() => {
    setMobileStaffPane('stage');
  }, [step]);

  function goToStep(nextStep) {
    if (!activeSession || nextStep < 1 || nextStep > 5) return;
    if (nextStep > step && gateError) {
      setShowGateAlert(true);
      return;
    }
    setNoticeText('');
    setShowGateAlert(false);
    setPrintReady(false);
    sync.updateSharedSession((old) => ({ ...old, step: nextStep }));
  }

  async function executeConfirmedAction() {
    const action = pendingAction;
    setPendingAction(null);

    if (action === 'clear' || action === 'finish-service') {
      if (role === 'staff') {
        await sync.endSessionAsStaff();
        setNoticeText('');
        setShowGateAlert(false);
      }
      return;
    }

    if (!activeSession || summaryError) {
      setNoticeText(summaryError || 'Ringkasan belum lengkap.');
      return;
    }

    const summary = buildSummaryText(activeSession);
    if (action === 'pdf') {
      downloadSummaryPdf(activeSession, template, 'Ringkasan-Affacadera.pdf');
      setNoticeText('Berkas Ringkasan (PDF) berhasil dibuat dan diunduh.');
      return;
    }

    if (action === 'print') {
      flushSync(() => setPrintReady(true));
      try {
        window.print();
      } catch {
        setPrintReady(false);
        setNoticeText('Browser tidak dapat membuka dialog cetak pada perangkat ini.');
      }
      return;
    }

    if (action === 'txt') {
      downloadTextFile(summary, 'Ringkasan-Affacadera.txt');
      setNoticeText('Unduhan ringkasan (.TXT) dimulai.');
      return;
    }

    if (action === 'share') {
      if (navigator.share) {
        try {
          await navigator.share({
            title: `Ringkasan Affacadera — ${template.title}`,
            text: summary,
          });
          setNoticeText('Ringkasan berhasil dibagikan.');
          return;
        } catch {
          // Fall back to clipboard
        }
      }
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(summary);
          setNoticeText('Ringkasan disalin ke papan klip perangkat.');
          return;
        } catch {
          // Fall back to download
        }
      }
      downloadTextFile(summary, 'Ringkasan-Affacadera.txt');
      setNoticeText('Berkas .TXT diunduh ke perangkat Anda.');
    }
  }

  const backdropImages =
    role === 'visitor'
      ? [
          { slot: 1, src: assetUrl('assets/backgrounds/visitor_bg_03_lotus_pond.webp') },
          { slot: 2, src: assetUrl('assets/backgrounds/visitor_bg_04_sunny_meadow.webp') },
        ]
      : [
          { slot: 1, src: assetUrl('assets/backgrounds/staff_bg_01_stream.webp') },
          { slot: 2, src: assetUrl('assets/backgrounds/staff_bg_02_lotus.webp') },
        ];

  return (
    <>
      <div className="screen-only">
        <div className="botanical-backdrop" aria-hidden="true">
          {backdropImages.map((img) => (
            <img
              key={img.slot}
              src={img.src}
              alt=""
              decoding="async"
              fetchPriority={sceneSlot === img.slot ? 'high' : 'low'}
              className={`botanical-backdrop-img ${sceneSlot === img.slot ? 'is-active' : ''}`}
            />
          ))}
        </div>

        <a className="skip-link" href="#main-content">
          Lewati ke isi utama
        </a>

        <HeaderBar
          role={role}
          loketId={loketId}
          textSize={textSize}
          onChangeTextSize={setTextSize}
          contrast={contrast}
          onToggleContrast={() => setContrast((v) => !v)}
          sceneSlot={sceneSlot}
          onChangeSceneSlot={setSceneOverride}
          showEndSession={role === 'staff' && Boolean(activeSession)}
          onEndSession={() => setPendingAction('clear')}
        />

        <main
          className={`app-shell ${isStaffSplit ? 'app-shell-split' : ''}`}
          id="main-content"
          tabIndex={-1}
        >
          {booting ? (
            <section className="bento-card stack" style={{ maxWidth: 520, margin: '20px auto' }}>
              <FishingPondMotion
                title="Mempersiapkan Loket Affacadera..."
                subtitle="Menghubungkan jalur sinkronisasi sementara tanpa menyimpan audio."
              />
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-soft"
                  onClick={() => setBooting(false)}
                >
                  Lewati
                </button>
              </div>
            </section>
          ) : role === 'visitor' ? (
            <VisitorView
              loketId={loketId}
              visitorId={visitorId}
              sync={sync}
              printLayout={printLayout}
              onChangePrintLayout={setPrintLayout}
              noticeText={noticeText}
              onRequestAction={setPendingAction}
            />
          ) : !activeSession ? (
            <StaffLobby
              loketId={loketId}
              roomId={roomId}
              queue={sync.queue}
              lanIp={sync.lanIp}
              transport={sync.transport}
              selectedTemplateId={lobbyTemplateId}
              onSelectTemplate={setLobbyTemplateId}
              onAcceptVisitor={(vId, tplId) => sync.acceptVisitor(vId, tplId)}
            />
          ) : isStaffSplit ? (
            <div className="staff-split-shell">
              <ServiceStepper
                compact
                step={step}
                visitorLabel={activeSession.visitorLabel}
                checkedDocsCount={checkedDocsCount}
                totalDocsCount={template.documents.length}
                onSelectStep={goToStep}
                openFlagsCount={openFlagsCount}
              />

              <div className="staff-mobile-split-tabs" role="tablist" aria-label="Panel kerja petugas">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileStaffPane === 'stage'}
                  className={`btn btn-sm ${
                    mobileStaffPane === 'stage' ? 'btn-primary' : 'btn-soft'
                  }`}
                  onClick={() => setMobileStaffPane('stage')}
                >
                  Tahap {step}: {currentStepObj.short}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileStaffPane === 'chat'}
                  className={`btn btn-sm ${
                    mobileStaffPane === 'chat' ? 'btn-primary' : 'btn-soft'
                  }`}
                  onClick={() => setMobileStaffPane('chat')}
                >
                  💬 Chat ({activeSession.messages.length})
                  {openFlagsCount > 0 ? ` · !${openFlagsCount}` : ''}
                </button>
              </div>

              <div className="staff-split-grid">
                <aside
                  className={`bento-card staff-split-chat ${
                    mobileStaffPane === 'chat' ? 'mobile-active' : ''
                  }`}
                  aria-label="Percakapan dua arah persisten"
                >
                  <ConversationStage
                    session={activeSession}
                    onUpdate={sync.updateSharedSession}
                    fixedRole="staff"
                    compactSplit
                    peerPresence={sync.peerPresence}
                    onPresenceChange={sync.sendPresence}
                  />
                </aside>

                <section
                  className={`bento-card staff-split-stage ${
                    mobileStaffPane === 'stage' ? 'mobile-active' : ''
                  }`}
                >
                  {step === 3 && (
                    <DocumentCheckStage
                      session={activeSession}
                      template={template}
                      onUpdate={sync.updateSharedSession}
                      viewerRole="staff"
                    />
                  )}
                  {step === 4 && (
                    <TeachBackStage
                      session={activeSession}
                      template={template}
                      onUpdate={sync.updateSharedSession}
                      viewerRole="staff"
                    />
                  )}
                  {step === 5 && (
                    <SummaryStage
                      session={activeSession}
                      template={template}
                      summaryError={summaryError}
                      printLayout={printLayout}
                      onChangePrintLayout={setPrintLayout}
                      noticeText={noticeText}
                      onRequestAction={setPendingAction}
                      viewerRole="staff"
                    />
                  )}

                  {step < 5 && gateError && (
                    <div
                      className={`notice mt-16 ${showGateAlert ? 'warn' : ''}`}
                      role={showGateAlert ? 'alert' : 'status'}
                    >
                      <span>{gateError}</span>
                    </div>
                  )}

                  <div className="stage-nav">
                    <button
                      type="button"
                      className="btn btn-soft"
                      onClick={() => goToStep(step - 1)}
                    >
                      ← Kembali
                    </button>

                    {step < 5 && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        aria-disabled={Boolean(gateError) || undefined}
                        onClick={() => goToStep(step + 1)}
                      >
                        Lanjut →
                      </button>
                    )}
                  </div>
                </section>
              </div>
            </div>
          ) : (
            <div className="bento-workspace">
              <aside className="bento-rail">
                <ServiceStepper
                  step={step}
                  visitorLabel={activeSession.visitorLabel}
                  checkedDocsCount={checkedDocsCount}
                  totalDocsCount={template.documents.length}
                  onSelectStep={goToStep}
                />

                <div className="bento-card">
                  <div className="os-widget-bar" style={{ marginBottom: 6 }}>
                    <span className="os-dots" aria-hidden="true">
                      <span className="os-dot red" />
                      <span className="os-dot amber" />
                      <span className="os-dot sage" />
                    </span>
                    <span className="os-code">KONTROL PETUGAS</span>
                  </div>
                  <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginBottom: 10 }}>
                    Hanya petugas yang dapat menutup sesi. Menutup sesi menghapus transkrip di kedua
                    perangkat.
                  </p>
                  <button
                    type="button"
                    className="btn btn-danger"
                    style={{ width: '100%' }}
                    onClick={() => setPendingAction('clear')}
                  >
                    Akhiri &amp; Hapus Sesi
                  </button>
                </div>
              </aside>

              <section className="bento-card">
                {step === 1 && (
                  <TemplateStage
                    session={activeSession}
                    template={template}
                    onUpdate={sync.updateSharedSession}
                  />
                )}
                {step === 2 && (
                  <ConversationStage
                    session={activeSession}
                    onUpdate={sync.updateSharedSession}
                    fixedRole="staff"
                    peerPresence={sync.peerPresence}
                    onPresenceChange={sync.sendPresence}
                  />
                )}

                {step < 5 && gateError && (
                  <div
                    className={`notice mt-16 ${showGateAlert ? 'warn' : ''}`}
                    role={showGateAlert ? 'alert' : 'status'}
                  >
                    <span>{gateError}</span>
                  </div>
                )}

                <div className="stage-nav">
                  {step > 1 ? (
                    <button
                      type="button"
                      className="btn btn-soft"
                      onClick={() => goToStep(step - 1)}
                    >
                      ← Kembali
                    </button>
                  ) : (
                    <span />
                  )}

                  {step < 5 && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      aria-disabled={Boolean(gateError) || undefined}
                      onClick={() => goToStep(step + 1)}
                    >
                      Lanjut →
                    </button>
                  )}
                </div>
              </section>
            </div>
          )}
        </main>

        <footer className="footer-inner">
          <span>Affacadera · Tim Anak Bunda (Case 2 — STACK 2026)</span>
          <span>Zero Raw Audio · Sinkronisasi Ephemeral 2-Perangkat</span>
        </footer>

        <PermissionModal
          pending={pendingAction}
          role={role}
          onCancel={() => setPendingAction(null)}
          onConfirm={executeConfirmedAction}
        />
      </div>

      <div className={`print-only ${printLayout === 'receipt' ? 'receipt' : ''}`}>
        <div className="demo-banner">{SIMULATION_BANNER}</div>
        {printReady && !summaryError && activeSession && step === 5 && template ? (
          <>
            {printLayout === 'receipt' && (
              <style>{`@page{size:80mm 230mm;margin:5mm}`}</style>
            )}
            <SummaryCard session={activeSession} template={template} />
          </>
        ) : (
          <p>Gunakan tombol Cetak Ringkasan pada sesi yang telah diverifikasi.</p>
        )}
      </div>
    </>
  );
}
