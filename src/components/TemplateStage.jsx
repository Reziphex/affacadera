import {
  COMM_PREFS,
  TEMPLATES,
  assetUrl,
  formatDate,
  invalidateTeach,
  templateStatus,
} from '../data/templates';

export default function TemplateStage({ session, template, onUpdate }) {
  const status = template ? templateStatus(template) : null;

  return (
    <div className="stack">
      <div className="os-widget-bar" style={{ marginBottom: 0 }}>
        <span className="os-dots" aria-hidden="true">
          <span className="os-dot red" />
          <span className="os-dot amber" />
          <span className="os-dot sage" />
        </span>
        <span className="os-code">STG-01 · TEMPLATE &amp; PREFERENSI</span>
      </div>

      <div className="stage-head" style={{ marginBottom: 0 }}>
        <div>
          <h2>1. Template Layanan &amp; Mode Komunikasi</h2>
          <p>Pastikan template masih berlaku dan sesuai dengan pilihan komunikasi pengunjung.</p>
        </div>
        <span className="badge good">Dual-Device Sync</span>
      </div>

      <fieldset className="mt-12">
        <legend>Template Layanan Resmi</legend>
        <div className="stack">
          {TEMPLATES.map((item) => {
            const st = templateStatus(item);
            const selected = template?.id === item.id;
            return (
              <label
                key={item.id}
                className={`template-card ${selected ? 'selected' : ''} ${
                  st === 'expired' ? 'expired-card' : ''
                }`}
                style={{ cursor: 'pointer' }}
              >
                <span className="template-top">
                  <span className="template-top-left">
                    <input
                      type="radio"
                      name="service-template"
                      value={item.id}
                      checked={selected}
                      onChange={() =>
                        onUpdate((old) => ({
                          ...old,
                          step: 1,
                          templateId: item.id,
                          docs: {},
                          docQuestions: {},
                          teach: { documents: '', next: '', discussed: false, matched: false },
                        }))
                      }
                    />
                    <span>
                      <strong>{item.title}</strong>
                      <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                        {item.version} · {item.owner}
                      </div>
                    </span>
                  </span>
                  <span className={`badge ${st === 'valid' ? 'good' : 'bad'}`}>
                    {st === 'valid' ? 'Aktif & Valid' : 'Kedaluwarsa'}
                  </span>
                </span>
                <div className="template-meta">
                  <span>Disetujui: {formatDate(item.approved)}</span>
                  <span>Review maksimal: {formatDate(item.reviewBy)}</span>
                </div>
              </label>
            );
          })}
        </div>
      </fieldset>

      {status === 'expired' && (
        <div className="notice bad" role="alert">
          <span>
            <strong>Template Kedaluwarsa:</strong> Batas peninjauan template ini sudah lewat. Pilih
            template aktif untuk melanjutkan.
          </span>
        </div>
      )}

      {status === 'valid' && (
        <>
          <fieldset className="mt-12">
            <legend>Preferensi Komunikasi Sesi Ini</legend>
            <div className="stack">
              {COMM_PREFS.map((pref) => (
                <label
                  key={pref.id}
                  className={`choice-card ${session.mode === pref.id ? 'selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="comm-pref"
                    value={pref.id}
                    checked={session.mode === pref.id}
                    onChange={() =>
                      onUpdate((old) =>
                        invalidateTeach(old, {
                          mode: pref.id,
                          consent: pref.id === 'bisindo' ? false : old.consent,
                        }),
                      )
                    }
                  />
                  <span>
                    <strong>{pref.title}</strong>
                    <p>{pref.desc}</p>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {session.mode === 'bisindo' && (
            <div className="bisindo-box" role="status">
              <img
                src={assetUrl('assets/illustrations/bisindo_support.webp')}
                alt="Ilustrasi dukungan pendamping BISINDO"
              />
              <div>
                <strong>Rujukan Pendamping BISINDO Aktif</strong>
                <p style={{ fontSize: '0.82rem', marginTop: 2 }}>
                  Pengunjung meminta pendamping BISINDO / JBI. Hubungkan ke petugas pendamping yang
                  tersedia atau alihkan ke mode teks bila disetujui.
                </p>
              </div>
            </div>
          )}

          {(session.mode === 'stt' || session.mode === 'typed') && (
            <label className="choice-card mt-12" htmlFor="visitor-consent">
              <input
                id="visitor-consent"
                type="checkbox"
                checked={session.consent}
                onChange={(e) =>
                  onUpdate((old) => invalidateTeach(old, { consent: e.target.checked }))
                }
              />
              <span>
                <strong>Persetujuan Pengunjung</strong>
                <p>Pengunjung menyetujui komunikasi tertulis sementara selama sesi ini.</p>
              </span>
            </label>
          )}
        </>
      )}
    </div>
  );
}
