import { useEffect, useState } from 'react';
import { assetUrl } from '../data/templates';

export function FishingPondMotion({
  title = 'Menunggu Pengunjung di Loket...',
  subtitle = 'Silakan pindai QR Code di meja loket untuk memulai sesi percakapan.',
  compact = false,
}) {
  const [imgSrc, setImgSrc] = useState(() => assetUrl('assets/characters/frog_fishing.webp'));

  return (
    <div className={`motion-stage ${compact ? 'compact' : ''}`} role="status" aria-live="polite">
      <div className="pond-scene" aria-hidden="true">
        <svg className="pond-svg" viewBox="0 0 300 185" fill="none">
          {/* Emerald lake surface */}
          <ellipse cx="195" cy="146" rx="96" ry="26" fill="#8CD4B2" />
          <ellipse cx="202" cy="144" rx="76" ry="18" fill="#5DBB94" opacity="0.55" />

          {/* Swimming fish below surface */}
          <g className="pond-fish">
            <ellipse cx="222" cy="149" rx="9" ry="4.5" fill="#F59E0B" />
            <polygon points="231,149 239,144 239,154" fill="#D97706" />
          </g>

          {/* Expanding ripples around bobber */}
          <ellipse
            className="pond-ripple-1"
            cx="183"
            cy="139"
            rx="14"
            ry="5"
            stroke="#1F5E3B"
            strokeWidth="1.8"
          />
          <ellipse
            className="pond-ripple-2"
            cx="183"
            cy="139"
            rx="14"
            ry="5"
            stroke="#0F766E"
            strokeWidth="1.5"
          />

          {/* Seamless fishing line continuation to bobbing float */}
          <line x1="181" y1="100" x2="183" y2="134" stroke="#475569" strokeWidth="1.3" />
          <g className="pond-bobber">
            <circle cx="183" cy="136" r="5.5" fill="#BE123C" stroke="#14281D" strokeWidth="1.5" />
            <path d="M178 136 A5 5 0 0 1 188 136 Z" fill="#FFFFFF" />
          </g>
        </svg>

        <img
          src={imgSrc}
          alt=""
          className="pond-frog-img"
          onError={() => setImgSrc(assetUrl('assets/characters/frog_01_traveler_sage.webp'))}
        />
      </div>

      <div className="motion-caption-pill">
        <strong style={{ display: 'block', fontSize: '0.96rem' }}>{title}</strong>
        {subtitle && (
          <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}

export function WelcomeScanMotion({ loketId = 'LOKET-01' }) {
  const [imgSrc, setImgSrc] = useState(() => assetUrl('assets/characters/frog_welcome.webp'));

  return (
    <div className="motion-stage" role="status" aria-live="polite">
      <div className="welcome-scene" aria-hidden="true">
        <div className="welcome-halo" />
        <span className="welcome-sparkle left">✦</span>
        <span className="welcome-sparkle right">✦</span>
        <img
          src={imgSrc}
          alt=""
          className="welcome-frog-img"
          onError={() => setImgSrc(assetUrl('assets/characters/frog_02_scholar_guide.webp'))}
        />
      </div>

      <div className="motion-caption-pill">
        <span className="badge good" style={{ marginBottom: 6 }}>
          Terhubung ke {loketId}
        </span>
        <h1 style={{ fontSize: '1.22rem' }}>Selamat datang di Loket Layanan Affacadera!</h1>
        <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
          Kami siap mendampingi komunikasi tertulis Anda dengan tenang, jelas, dan terverifikasi.
        </p>
      </div>
    </div>
  );
}

export function ThankYouOjigiMotion({ onRestart, restartLabel = 'Siap untuk Pengunjung Berikutnya' }) {
  const [phase, setPhase] = useState('upright'); // 'upright' -> 'bowing' -> 'restored'
  const [cycle, setCycle] = useState(0);
  const [uprightSrc, setUprightSrc] = useState(() =>
    assetUrl('assets/characters/frog_ojigi_upright.webp'),
  );
  const [bowSrc, setBowSrc] = useState(() => assetUrl('assets/characters/frog_ojigi_bow.webp'));

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setPhase('restored');
      return undefined;
    }

    setPhase('upright');
    const t1 = window.setTimeout(() => setPhase('bowing'), 950);
    const t2 = window.setTimeout(() => setPhase('restored'), 2900);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [cycle]);

  const currentImg = phase === 'bowing' ? bowSrc : uprightSrc;
  const fallbackImg = assetUrl('assets/characters/frog_07_pouring_tea.webp');

  return (
    <div className="motion-stage" role="status" aria-live="polite">
      <div className="ojigi-scene" aria-hidden="true">
        <div className="ojigi-mat" />
        <img
          src={currentImg}
          alt=""
          className={`ojigi-frog-img phase-${phase}`}
          onError={(e) => {
            if (phase === 'bowing') setBowSrc(fallbackImg);
            else setUprightSrc(fallbackImg);
            e.currentTarget.src = fallbackImg;
          }}
        />
      </div>

      <div className="motion-caption-pill">
        <span className="badge good" style={{ marginBottom: 6 }}>
          {phase === 'bowing' ? 'Menghaturkan Terima Kasih...' : 'Sesi Ditutup · Privasi Terjaga'}
        </span>
        <h1 style={{ fontSize: '1.25rem' }}>Terima kasih!</h1>
        <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
          Sesi percakapan telah diakhiri oleh petugas dan data sementara di perangkat telah dihapus.
        </p>
      </div>

      <div className="bubble-actions" style={{ justifyContent: 'center' }}>
        <button type="button" className="btn btn-sm btn-soft" onClick={() => setCycle((c) => c + 1)}>
          Putar Ulang Salam
        </button>
        {onRestart && (
          <button type="button" className="btn btn-primary" onClick={onRestart}>
            {restartLabel}
          </button>
        )}
      </div>
    </div>
  );
}
