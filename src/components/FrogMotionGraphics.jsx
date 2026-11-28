import { assetUrl } from '../data/templates';

export function FishingPondMotion({
  title = 'Menunggu Pengunjung di Loket',
  subtitle = 'Silakan pindai kode QR pada meja loket untuk memulai sesi komunikasi tertulis.',
  compact = false,
}) {
  return (
    <div className={`civic-empty-state ${compact ? 'compact' : ''}`} role="status" aria-live="polite">
      <div className="civic-icon-badge" aria-hidden="true">
        <img src={assetUrl('assets/logo.png')} alt="" className="civic-brand-emblem" />
      </div>
      <div className="civic-empty-copy">
        <strong>{title}</strong>
        {subtitle && <p>{subtitle}</p>}
      </div>
    </div>
  );
}

export function WelcomeScanMotion({ loketId = 'LOKET-01' }) {
  return (
    <div className="civic-welcome-banner" role="status" aria-live="polite">
      <img src={assetUrl('assets/logo.png')} alt="Logo Affacadera" className="civic-welcome-logo" />
      <div>
        <span className="badge good" style={{ marginBottom: 6 }}>
          Terhubung · {loketId}
        </span>
        <h1 style={{ fontSize: '1.2rem', fontWeight: 700, letterSpacing: '-0.015em' }}>
          Selamat Datang di Layanan Loket Affacadera
        </h1>
        <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
          Komunikasi layanan tertulis Bahasa Indonesia dengan ceklis dokumen resmi dan langkah
          berikutnya yang terverifikasi.
        </p>
      </div>
    </div>
  );
}

export function ThankYouOjigiMotion({
  onRestart,
  restartLabel = 'Mulai Sesi Baru',
}) {
  return (
    <div className="civic-empty-state" role="status" aria-live="polite">
      <div className="civic-icon-badge verified" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      </div>
      <div className="civic-empty-copy">
        <span className="badge good" style={{ marginBottom: 8 }}>
          Sesi Selesai · Data Sementara Dihapus
        </span>
        <h1 style={{ fontSize: '1.22rem', fontWeight: 700, marginBottom: 4 }}>
          Terima Kasih atas Kunjungan Anda
        </h1>
        <p>
          Sesi layanan telah ditutup oleh petugas. Seluruh transkrip percakapan sementara telah
          dihapus secara otomatis untuk menjaga privasi Anda.
        </p>
      </div>
      {onRestart && (
        <div style={{ marginTop: 12 }}>
          <button type="button" className="btn btn-primary" onClick={onRestart}>
            {restartLabel}
          </button>
        </div>
      )}
    </div>
  );
}
