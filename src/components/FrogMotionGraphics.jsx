import { assetUrl } from '../data/templates';

function DolphinSwimCanvas({ compact = false }) {
  return (
    <div className={`dolphin-swim-stage ${compact ? 'compact' : ''}`} aria-hidden="true">
      {/* Soft sunlit ocean rays & sparkles */}
      <span className="foku-sparkle s1">✦</span>
      <span className="foku-sparkle s2">✦</span>
      <span className="foku-sparkle s3">✦</span>

      {/* Rising subtle water bubbles */}
      <span className="ocean-bubble b1" />
      <span className="ocean-bubble b2" />
      <span className="ocean-bubble b3" />

      {/* Swimming dolphin + acoustic communication sonar waves */}
      <div className="dolphin-swimmer-wrap">
        <svg className="dolphin-sonar-svg" viewBox="0 0 80 80" fill="none">
          <path
            className="sonar-arc a1"
            d="M22 24 C34 32, 34 48, 22 56"
            stroke="#3B82F6"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            className="sonar-arc a2"
            d="M36 16 C54 29, 54 51, 36 64"
            stroke="#60A5FA"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            className="sonar-arc a3"
            d="M50 10 C72 26, 72 54, 50 70"
            stroke="#93C5FD"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
        <img
          src={assetUrl('assets/characters/dolphin_swim.webp')}
          alt=""
          className="dolphin-swim-img"
        />
      </div>

      {/* Gentle animated foreground wave shimmer */}
      <svg className="ocean-wave-fg" viewBox="0 0 400 36" preserveAspectRatio="none">
        <path
          className="wave-path-back"
          d="M0 18 Q50 6 100 18 T200 18 T300 18 T400 18 L400 36 L0 36 Z"
          fill="rgba(255,255,255,0.42)"
        />
        <path
          className="wave-path-front"
          d="M0 22 Q50 32 100 22 T200 22 T300 22 T400 22 L400 36 L0 36 Z"
          fill="rgba(255,255,255,0.72)"
        />
      </svg>
    </div>
  );
}

export function DolphinPeekHeader({ subtitle = 'Siap mendampingi komunikasi loket bersama Anda!' }) {
  return (
    <div className="dolphin-peek-header" aria-hidden="true">
      <p className="dolphin-peek-sub">{subtitle}</p>
      <div className="dolphin-peek-stage">
        <span className="foku-sparkle peek-s1">✦</span>
        <span className="foku-sparkle peek-s2">✦</span>
        <img
          src={assetUrl('assets/characters/dolphin_peek.webp')}
          alt=""
          className="dolphin-peek-img"
        />
      </div>
    </div>
  );
}

export function FishingPondMotion({
  title = 'Menunggu Pengunjung di Loket',
  subtitle = 'Pindai QR Code loket untuk memulai percakapan tertulis yang terverifikasi.',
  compact = false,
}) {
  return (
    <div className={`foku-hero-card ${compact ? 'compact' : ''}`} role="status" aria-live="polite">
      <div className="foku-speech-bubble">
        <strong>{title}</strong>
        {subtitle && <span>{subtitle}</span>}
      </div>

      <DolphinSwimCanvas compact={compact} />

      <div className="foku-stat-row">
        <div className="foku-stat-tile">
          <span className="foku-stat-label">Privasi Audio</span>
          <strong className="foku-stat-val">0% Disimpan</strong>
        </div>
        <div className="foku-stat-tile">
          <span className="foku-stat-label">Sinkronisasi</span>
          <strong className="foku-stat-val">Real-Time</strong>
        </div>
      </div>
    </div>
  );
}

export function WelcomeScanMotion({ loketId = 'LOKET-01' }) {
  return (
    <div className="foku-hero-card" role="status" aria-live="polite">
      <div className="foku-hero-top-meta">
        <span className="foku-pill-tag">Affacadera · {loketId}</span>
      </div>

      <div className="foku-speech-bubble">
        <strong>Selamat datang di loket layanan!</strong>
        <span>Pilih cara komunikasi yang paling nyaman untuk Anda di bawah ini.</span>
      </div>

      <DolphinSwimCanvas />

      <div className="foku-stat-row">
        <div className="foku-stat-tile">
          <span className="foku-stat-label">Bahasa Utama</span>
          <strong className="foku-stat-val">Teks id-ID</strong>
        </div>
        <div className="foku-stat-tile">
          <span className="foku-stat-label">Dukungan Lain</span>
          <strong className="foku-stat-val">BISINDO</strong>
        </div>
      </div>
    </div>
  );
}

export function ThankYouOjigiMotion({
  onRestart,
  restartLabel = 'Mulai Sesi Baru',
}) {
  return (
    <div className="foku-hero-card" role="status" aria-live="polite">
      <div className="foku-speech-bubble">
        <strong>Terima kasih atas kunjungan Anda!</strong>
        <span>Sesi ditutup oleh petugas &amp; seluruh data percakapan sementara telah dihapus.</span>
      </div>

      <DolphinSwimCanvas />

      <div className="foku-stat-row">
        <div className="foku-stat-tile">
          <span className="foku-stat-label">Status Sesi</span>
          <strong className="foku-stat-val">Terverifikasi</strong>
        </div>
        <div className="foku-stat-tile">
          <span className="foku-stat-label">Data Transkrip</span>
          <strong className="foku-stat-val">Terhapus ✓</strong>
        </div>
      </div>

      {onRestart && (
        <div style={{ width: '100%', marginTop: 12 }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={onRestart}
          >
            {restartLabel}
          </button>
        </div>
      )}
    </div>
  );
}
