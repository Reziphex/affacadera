import { SERVICE_STEPS } from '../data/templates';

export default function ServiceStepper({
  step,
  visitorLabel,
  checkedDocsCount,
  totalDocsCount,
  onSelectStep,
  compact = false,
  openFlagsCount = 0,
}) {
  const percent = Math.round((step / SERVICE_STEPS.length) * 100);
  const currentStepObj = SERVICE_STEPS.find((item) => item.id === step) || SERVICE_STEPS[0];

  if (compact) {
    const miniRadius = 19;
    const miniCirc = 2 * Math.PI * miniRadius;
    const miniOffset = miniCirc * (1 - percent / 100);

    return (
      <nav className="bento-card stepper-compact-bar" aria-label="Tahap layanan loket">
        <div className="stepper-compact-left">
          <div className="progress-ring-mini" aria-label={`Progres ${percent} persen`}>
            <svg className="progress-ring-svg" width="48" height="48" viewBox="0 0 48 48">
              <circle className="progress-ring-track mini" cx="24" cy="24" r={miniRadius} />
              <circle
                className="progress-ring-fill mini"
                cx="24"
                cy="24"
                r={miniRadius}
                strokeDasharray={miniCirc}
                strokeDashoffset={miniOffset}
              />
            </svg>
            <span className="progress-ring-mini-text">{percent}%</span>
          </div>

          <div style={{ minWidth: 0 }}>
            <div className="stepper-compact-meta">
              <span className="os-code">SESI · {visitorLabel || 'PENGUNJUNG'}</span>
              <span className="badge good">
                Berkas {checkedDocsCount}/{totalDocsCount}
              </span>
              {openFlagsCount > 0 && (
                <span className="badge warn">⚠ {openFlagsCount} Belum Jelas</span>
              )}
            </div>
            <div className="stepper-compact-title">
              Tahap {step}/{SERVICE_STEPS.length}: {currentStepObj.title}
            </div>
          </div>
        </div>

        <ol className="stepper-list horizontal">
          {SERVICE_STEPS.map((item) => {
            const isCurrent = item.id === step;
            const isComplete = item.id < step;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={`step-pill ${isCurrent ? 'current' : ''} ${
                    isComplete ? 'complete' : ''
                  }`}
                  disabled={item.id > step}
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => onSelectStep(item.id)}
                >
                  <span className="step-num" aria-hidden="true">
                    {isComplete ? '✓' : item.id}
                  </span>
                  <span>{item.short}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    );
  }

  const radius = 31;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - percent / 100);

  return (
    <nav className="bento-card" aria-label="Tahap layanan loket">
      <div className="os-widget-bar">
        <span className="os-dots" aria-hidden="true">
          <span className="os-dot red" />
          <span className="os-dot amber" />
          <span className="os-dot sage" />
        </span>
        <span className="os-code">SESI AKTIF · {visitorLabel || 'PENGUNJUNG'}</span>
      </div>

      <div className="stepper-bento-top">
        <div className="progress-ring-wrap" aria-label={`Progres ${percent} persen`}>
          <svg className="progress-ring-svg" width="76" height="76" viewBox="0 0 76 76">
            <circle className="progress-ring-track" cx="38" cy="38" r={radius} />
            <circle
              className="progress-ring-fill"
              cx="38"
              cy="38"
              r={radius}
              strokeDasharray={circumference}
              strokeDashoffset={strokeOffset}
            />
          </svg>
          <span className="progress-ring-text">{percent}%</span>
        </div>

        <div style={{ minWidth: 0 }}>
          <span className="badge good">Terhubung Real-Time</span>
          <div style={{ fontWeight: 850, fontSize: '0.96rem', marginTop: 4 }}>
            {currentStepObj.title}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
            Tahap {step} dari {SERVICE_STEPS.length}
          </div>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-tile">
          <div>
            <div className="kpi-label">Tahap Aktif</div>
            <div className="kpi-value">0{step}</div>
          </div>
          <span className="kpi-arrow" aria-hidden="true">
            ↗
          </span>
        </div>

        <div className="kpi-tile">
          <div>
            <div className="kpi-label">Berkas Dicek</div>
            <div className="kpi-value">
              {checkedDocsCount}/{totalDocsCount}
            </div>
          </div>
          <span className="kpi-arrow" aria-hidden="true">
            ↗
          </span>
        </div>
      </div>

      <ol className="stepper-list">
        {SERVICE_STEPS.map((item) => {
          const isCurrent = item.id === step;
          const isComplete = item.id < step;
          return (
            <li key={item.id}>
              <button
                type="button"
                className={`step-pill ${isCurrent ? 'current' : ''} ${
                  isComplete ? 'complete' : ''
                }`}
                disabled={item.id > step}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onSelectStep(item.id)}
              >
                <span className="step-num" aria-hidden="true">
                  {isComplete ? '✓' : item.id}
                </span>
                <span>{item.short}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
