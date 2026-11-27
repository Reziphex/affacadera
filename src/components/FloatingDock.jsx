import { useState } from 'react';

export default function FloatingDock({
  scene,
  step,
  theme,
  onChangeTheme,
  textSize,
  onChangeTextSize,
  contrast,
  onToggleContrast,
  hasSessionData,
  onGoService,
  onGoQuickChat,
  onClearSession,
}) {
  const [openSettings, setOpenSettings] = useState(false);

  return (
    <div className="floating-dock-wrap" aria-label="Navigasi cepat mobile">
      {openSettings && (
        <div className="dock-popover" role="dialog" aria-label="Pengaturan tampilan cepat">
          <div className="os-widget-bar" style={{ marginBottom: 4 }}>
            <span className="os-dots" aria-hidden="true">
              <span className="os-dot red" />
              <span className="os-dot amber" />
              <span className="os-dot sage" />
            </span>
            <span className="os-code">TAMPILAN · AKSES</span>
          </div>

          <div className="theme-pill-switch" style={{ justifyContent: 'space-between' }}>
            <button
              type="button"
              className={`theme-pill-btn ${theme === 'sage' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => onChangeTheme('sage')}
            >
              ☀️ Sage Cream
            </button>
            <button
              type="button"
              className={`theme-pill-btn ${theme === 'night' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => onChangeTheme('night')}
            >
              🌙 Night Bento
            </button>
          </div>

          <div className="chip-scroll">
            {[
              ['normal', 'Teks Normal'],
              ['large', 'Teks Besar'],
              ['extra', 'Ekstra Besar'],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`quick-chip ${textSize === val ? 'active-chip' : ''}`}
                onClick={() => onChangeTextSize(val)}
              >
                {label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${contrast ? 'btn-primary' : 'btn-soft'}`}
              style={{ flex: 1 }}
              aria-pressed={contrast}
              onClick={onToggleContrast}
            >
              {contrast ? '✓ Kontras AAA Aktif' : 'Kontras Tinggi AAA'}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-soft"
              onClick={() => setOpenSettings(false)}
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      <nav className="floating-dock" aria-label="Dok navigasi bawah">
        <button
          type="button"
          className={`dock-btn ${scene === 'service' ? 'active' : ''}`}
          onClick={() => {
            setOpenSettings(false);
            onGoService();
          }}
        >
          <span>Loket</span>
          {scene === 'service' && <span className="dock-badge">{step}/5</span>}
        </button>

        <button
          type="button"
          className={`dock-btn ${scene === 'daily' ? 'active' : ''}`}
          onClick={() => {
            setOpenSettings(false);
            onGoQuickChat();
          }}
        >
          <span>Obrolan</span>
        </button>

        <button
          type="button"
          className={`dock-btn ${openSettings ? 'active' : ''}`}
          aria-expanded={openSettings}
          onClick={() => setOpenSettings((v) => !v)}
        >
          <span>Tampilan</span>
        </button>

        <button
          type="button"
          className="dock-btn"
          disabled={!hasSessionData && scene !== 'daily'}
          onClick={() => {
            setOpenSettings(false);
            onClearSession();
          }}
        >
          <span>Reset</span>
        </button>
      </nav>
    </div>
  );
}
