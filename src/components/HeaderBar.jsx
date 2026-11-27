import { SIMULATION_BANNER, assetUrl } from '../data/templates';

const ROLE_SCENES = {
  staff: [
    { slot: 1, label: 'Sungai' },
    { slot: 2, label: 'Teratai' },
  ],
  visitor: [
    { slot: 1, label: 'Teratai' },
    { slot: 2, label: 'Padang' },
  ],
};

export default function HeaderBar({
  role,
  loketId,
  textSize,
  onChangeTextSize,
  contrast,
  onToggleContrast,
  sceneSlot = 1,
  onChangeSceneSlot = null,
  showEndSession,
  onEndSession,
}) {
  const scenes = ROLE_SCENES[role] || ROLE_SCENES.staff;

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
              <img src={assetUrl('assets/svg-icons/brand-logo.svg')} alt="" aria-hidden="true" />
            </span>
            <div>
              <div className="brand-name">Affacadera</div>
              <div className="brand-sub">
                {role === 'visitor'
                  ? `Pengunjung · ${loketId}`
                  : `Konsol Petugas Loket · ${loketId}`}
              </div>
            </div>
          </div>

          <div className="settings-bar">
            {onChangeSceneSlot && (
              <div className="scene-switch-pill" role="group" aria-label="Pilih suasana latar">
                {scenes.map((item) => (
                  <button
                    key={item.slot}
                    type="button"
                    className={`scene-chip ${sceneSlot === item.slot ? 'active' : ''}`}
                    aria-pressed={sceneSlot === item.slot}
                    onClick={() => onChangeSceneSlot(item.slot)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            <label className="text-scale-label" htmlFor="text-size-select">
              <span>Teks</span>
              <select
                id="text-size-select"
                value={textSize}
                onChange={(e) => onChangeTextSize(e.target.value)}
              >
                <option value="normal">Normal</option>
                <option value="large">Besar</option>
                <option value="extra">Ekstra</option>
              </select>
            </label>

            <button
              type="button"
              className={`btn btn-sm ${contrast ? 'btn-primary' : 'btn-soft'}`}
              aria-pressed={contrast}
              onClick={onToggleContrast}
            >
              <img
                src={assetUrl('assets/svg-icons/contrast-toggle.svg')}
                alt=""
                aria-hidden="true"
                className="btn-icon"
              />
              <span>Kontras</span>
            </button>

            {role === 'staff' && showEndSession && (
              <button type="button" className="btn btn-sm btn-danger" onClick={onEndSession}>
                <img
                  src={assetUrl('assets/svg-icons/privacy-purge.svg')}
                  alt=""
                  aria-hidden="true"
                  className="btn-icon"
                />
                <span>Akhiri &amp; Hapus Sesi</span>
              </button>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
