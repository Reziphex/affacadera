import { useMemo, useState } from 'react';
import { TEMPLATES, formatDate, templateStatus } from '../data/templates';
import { buildQrMatrix } from '../utils/qrSvg';
import { FishingPondMotion } from './FrogMotionGraphics';

export default function StaffLobby({
  loketId,
  roomId = '',
  queue,
  lanIp,
  transport,
  selectedTemplateId,
  onSelectTemplate,
  onAcceptVisitor,
}) {
  const [copied, setCopied] = useState(false);

  const selectedTemplate =
    TEMPLATES.find((t) => t.id === selectedTemplateId) || TEMPLATES[0];
  const tplStatus = templateStatus(selectedTemplate);

  const sameOriginVisitorUrl = useMemo(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('loket', loketId);
    if (roomId) {
      url.searchParams.set('room', roomId);
    }
    url.hash = '';
    return url.toString();
  }, [loketId, roomId]);

  const qrTargetUrl = useMemo(() => {
    const url = new URL(sameOriginVisitorUrl);
    if (
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1') &&
      lanIp &&
      lanIp !== 'localhost'
    ) {
      url.hostname = lanIp;
    }
    return url.toString();
  }, [sameOriginVisitorUrl, lanIp]);

  const qrMatrix = useMemo(() => buildQrMatrix(qrTargetUrl), [qrTargetUrl]);

  async function handleCopyQrUrl() {
    try {
      await navigator.clipboard.writeText(qrTargetUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="lobby-grid">
      {/* Left Bento Card: QR Code & Template Preset */}
      <section className="bento-card qr-card" aria-labelledby="qr-loket-title">
        <div className="os-widget-bar" style={{ width: '100%', marginBottom: 0 }}>
          <span className="os-dots" aria-hidden="true">
            <span className="os-dot red" />
            <span className="os-dot amber" />
            <span className="os-dot sage" />
          </span>
          <span className="os-code">QR · {loketId}</span>
        </div>

        <span className="badge good">
          {transport === 'sse'
            ? '● Sinkronisasi Real-Time Aktif (Server Lokal)'
            : transport === 'cloud'
              ? '● Sinkronisasi Real-Time Lintas Perangkat Aktif'
              : transport === 'broadcast'
                ? '● Mode Browser Lokal Aktif'
                : '○ Menghubungkan Sinkronisasi...'}
        </span>

        <div>
          <h1 id="qr-loket-title" style={{ fontSize: '1.22rem' }}>
            Pindai QR untuk Mulai Chat
          </h1>
          <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
            Letakkan QR ini di meja/kaca loket. Pelanggan cukup scan dengan kamera HP tanpa instal
            aplikasi.
          </p>
        </div>

        <div className="qr-frame" aria-label={`QR Code menuju ${qrTargetUrl}`}>
          <svg
            viewBox={`0 0 ${qrMatrix.count + 4} ${qrMatrix.count + 4}`}
            role="img"
            aria-label="QR Code Loket Affacadera"
          >
            <rect width={qrMatrix.count + 4} height={qrMatrix.count + 4} fill="#FFFFFF" />
            {qrMatrix.rects.map((cell, idx) => (
              <rect
                key={idx}
                x={cell.x + 2}
                y={cell.y + 2}
                width={1}
                height={1}
                fill="#14281D"
              />
            ))}
          </svg>
        </div>

        <div className="qr-url-pill">{qrTargetUrl}</div>

        <div className="bubble-actions" style={{ justifyContent: 'center', width: '100%' }}>
          <button type="button" className="btn btn-sm btn-soft" onClick={handleCopyQrUrl}>
            {copied ? '✓ Link Disalin' : 'Salin Link QR'}
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => window.open(sameOriginVisitorUrl, '_blank', 'noopener')}
          >
            Buka Simulasi HP Pengunjung ↗
          </button>
        </div>

        <div className="notice" style={{ textAlign: 'left', width: '100%' }}>
          <span style={{ fontSize: '0.78rem' }}>
            <strong>Pengunjung tanpa HP?</strong> Sediakan 1 tablet tamu di sisi luar kaca yang
            membuka link di atas—petugas tetap diam di balik kaca tanpa memutar laptop.
          </span>
        </div>
      </section>

      {/* Right Bento Card: Template Readiness + Incoming Queue */}
      <div className="stack">
        <section className="bento-card stack" aria-labelledby="staff-template-prep">
          <div className="os-widget-bar" style={{ marginBottom: 0 }}>
            <span className="os-dots" aria-hidden="true">
              <span className="os-dot red" />
              <span className="os-dot amber" />
              <span className="os-dot sage" />
            </span>
            <span className="os-code">TEMPLATE · SIAP PAKAI</span>
          </div>

          <h2 id="staff-template-prep" style={{ fontSize: '1.05rem' }}>
            1. Template Layanan Aktif untuk Sesi Berikutnya
          </h2>

          <div className="stack">
            {TEMPLATES.map((tpl) => {
              const st = templateStatus(tpl);
              const selected = tpl.id === selectedTemplateId;
              return (
                <label
                  key={tpl.id}
                  className={`template-card ${selected ? 'selected' : ''} ${
                    st === 'expired' ? 'expired-card' : ''
                  }`}
                  style={{ cursor: 'pointer' }}
                >
                  <span className="template-top">
                    <span className="template-top-left">
                      <input
                        type="radio"
                        name="lobby-template"
                        checked={selected}
                        onChange={() => onSelectTemplate(tpl.id)}
                      />
                      <span>
                        <strong>{tpl.title}</strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                          {tpl.version} · {tpl.owner}
                        </div>
                      </span>
                    </span>
                    <span className={`badge ${st === 'valid' ? 'good' : 'bad'}`}>
                      {st === 'valid' ? 'Aktif & Valid' : 'Kedaluwarsa'}
                    </span>
                  </span>
                  <div className="template-meta">
                    <span>Disetujui: {formatDate(tpl.approved)}</span>
                    <span>Review maksimal: {formatDate(tpl.reviewBy)}</span>
                  </div>
                </label>
              );
            })}
          </div>

          {tplStatus === 'expired' && (
            <div className="notice bad" role="alert">
              <span>
                <strong>Template Kedaluwarsa:</strong> Pemilik layanan harus memperbarui template
                ini sebelum petugas bisa menerima sesi baru.
              </span>
            </div>
          )}
        </section>

        <section className="bento-card stack" aria-labelledby="queue-heading">
          <div className="os-widget-bar" style={{ marginBottom: 0 }}>
            <span className="os-dots" aria-hidden="true">
              <span className="os-dot red" />
              <span className="os-dot amber" />
              <span className="os-dot sage" />
            </span>
            <span className="os-code">ANTREAN · {queue.length} MENUNGGU</span>
          </div>

          <div className="stage-head" style={{ marginBottom: 0 }}>
            <div>
              <h2 id="queue-heading" style={{ fontSize: '1.08rem' }}>
                2. Antrean Pengunjung Masuk
              </h2>
              <p>Terima pengunjung yang baru memindai QR Code untuk memulai sesi chat.</p>
            </div>
            <span className={`badge ${queue.length > 0 ? 'good' : ''}`}>
              {queue.length} menunggu
            </span>
          </div>

          {queue.length === 0 ? (
            <FishingPondMotion
              compact
              title="Standby di Loket — Menunggu Pengunjung"
              subtitle="Saat pelanggan memindai QR Code dan meminta komunikasi, kartu notifikasi akan muncul di sini."
            />
          ) : (
            <div className="stack">
              {queue.map((item) => {
                const prefLabel = {
                  stt: 'Teks + Suara Live Petugas',
                  typed: 'Mode Ketik Langsung',
                  bisindo: 'Meminta Pendamping BISINDO',
                }[item.preferredMode];

                return (
                  <article key={item.visitorId} className="queue-card-item">
                    <div className="queue-pulse-badge">
                      <span className="queue-pulse-dot" aria-hidden="true" />
                      <span>PENGUNJUNG BARU MENUNGGU</span>
                    </div>

                    <div>
                      <strong style={{ fontSize: '1.05rem' }}>{item.label}</strong>
                      <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                        Preferensi: <strong>{prefLabel}</strong> · Persetujuan:{' '}
                        {item.consent ? 'Sudah disetujui' : 'Perlu konfirmasi di loket'}
                      </p>
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={tplStatus !== 'valid'}
                      onClick={() => onAcceptVisitor(item.visitorId, selectedTemplateId)}
                    >
                      Terima &amp; Masuk Ruang Chat →
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
