import { SIMULATION_BANNER, assetUrl } from '../data/templates';

export default function HeaderBar({
  role,
  loketId,
  textSize,
  onChangeTextSize,
  contrast,
  onToggleContrast,
  showEndSession,
  onEndSession,
}) {
  return (
    <>
      <div className="demo-banner">
        <span className="banner-dot" aria-hidden="true" />
        <span>{SIMULATION_BANNER}</span>
      </div>
      <header className="site-head">
        <div className="head-inner">
          <div className="brand">
            <span className="brand-mark">
              <img src={assetUrl('assets/logo.png')} alt="Logo Affacadera" />
            </span>
            <div>
              <div className="brand-name">Affacadera</div>
              <div className="brand-sub">
                {role === 'visitor'
                  ? `Layar Pengunjung · ${loketId}`
                  : `Konsol Petugas Loket · ${loketId}`}
              </div>
            </div>
          </div>

          <div className="settings-bar">
            <label className="text-scale-label" htmlFor="text-size-select">
              <span>Ukuran Teks</span>
              <select
                id="text-size-select"
                value={textSize}
                onChange={(e) => onChangeTextSize(e.target.value)}
              >
                <option value="normal">Standar</option>
                <option value="large">Besar</option>
                <option value="extra">Ekstra Besar</option>
              </select>
            </label>

            <button
              type="button"
              className={`btn btn-sm ${contrast ? 'btn-primary' : 'btn-soft'}`}
              aria-pressed={contrast}
              onClick={onToggleContrast}
            >
              <span>Kontras Tinggi</span>
            </button>

            {role === 'staff' && showEndSession && (
              <button type="button" className="btn btn-sm btn-danger" onClick={onEndSession}>
                <span>Akhiri &amp; Hapus Sesi</span>
              </button>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
