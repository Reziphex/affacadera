import { DOC_STATES, SCOPE_NOTE, assetUrl, formatDate } from '../data/templates';

export function SummaryCard({ session, template }) {
  const groups = DOC_STATES.map((state) => ({
    state,
    items: template.documents.filter((_, idx) => session.docs[idx] === state.id),
  }));
  const escalations = Object.entries(session.docQuestions).filter(
    ([, q]) => q.status === 'escalated',
  );

  return (
    <article className="summary-card">
      <div>
        <h3>{template.title}</h3>
        <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
          Template {template.version} · Disetujui {formatDate(template.approved)} · {template.owner}
        </p>
      </div>

      <section className="summary-section">
        <h4>Status Dokumen</h4>
        <div className="stack" style={{ marginTop: 6 }}>
          {groups.map(({ state, items }) => (
            <div key={state.id}>
              <span className={`badge ${state.tone}`}>{state.label}</span>
              <ul>
                {(items.length > 0 ? items : ['Tidak ada.']).map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="summary-section">
        <h4>Langkah Berikutnya</h4>
        <p style={{ fontSize: '0.88rem' }}>
          <strong>Waktu:</strong> {template.when}
        </p>
        <p style={{ fontSize: '0.88rem' }}>
          <strong>Lokasi:</strong> {template.where}
        </p>
      </section>

      <section className="summary-section">
        <h4>Pemahaman yang Telah Diverifikasi</h4>
        <p style={{ fontSize: '0.88rem' }}>
          <strong>Dokumen perlu dilengkapi:</strong> {session.teach.documents.trim()}
        </p>
        <p style={{ fontSize: '0.88rem' }}>
          <strong>Waktu &amp; lokasi menurut pengunjung:</strong> {session.teach.next.trim()}
        </p>
      </section>

      <section className="summary-section">
        <h4>Catatan Konfirmasi Atasan</h4>
        {escalations.length > 0 ? (
          <ul>
            {escalations.map(([idx, q]) => (
              <li key={idx}>
                <strong>{template.documents[idx]}:</strong> {q.text.trim()}
              </li>
            ))}
          </ul>
        ) : (
          <p style={{ fontSize: '0.86rem' }}>Tidak ada.</p>
        )}
      </section>

      <p className="summary-section" style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
        {SCOPE_NOTE}
      </p>
    </article>
  );
}

export default function SummaryStage({
  session,
  template,
  summaryError,
  printLayout,
  onChangePrintLayout,
  noticeText,
  onRequestAction,
  viewerRole = 'staff',
}) {
  const isVisitor = viewerRole === 'visitor';
  const completeCount = template.documents.filter((_, i) => session.docs[i] === 'complete').length;
  const missingCount = template.documents.filter((_, i) => session.docs[i] === 'missing').length;

  return (
    <div className="stack">
      <div className="os-widget-bar" style={{ marginBottom: 0 }}>
        <span className="os-dots" aria-hidden="true">
          <span className="os-dot red" />
          <span className="os-dot amber" />
          <span className="os-dot sage" />
        </span>
        <span className="os-code">STG-05 · RINGKASAN</span>
      </div>

      <div className="stage-head" style={{ marginBottom: 0 }}>
        <div>
          <h2>5. Ringkasan Bawa Pulang</h2>
          <p>
            {isVisitor
              ? 'Cetak dan simpan ringkasan resmi berformat PDF ini ke HP Anda sebelum petugas menutup sesi.'
              : 'Cetak ringkasan resmi berformat PDF untuk pengunjung atau arahkan pengunjung mencetak PDF langsung di HP mereka.'}
          </p>
        </div>
        <img
          src={assetUrl('assets/svg-icons/export-print.svg')}
          alt=""
          aria-hidden="true"
          style={{ width: 32, height: 32 }}
        />
      </div>

      <div className="kpi-grid" style={{ marginTop: 4 }}>
        <div className="kpi-tile">
          <div>
            <div className="kpi-label">Dokumen Lengkap</div>
            <div className="kpi-value">{completeCount}</div>
          </div>
          <span className="kpi-arrow" aria-hidden="true">
            ↗
          </span>
        </div>
        <div className="kpi-tile">
          <div>
            <div className="kpi-label">Perlu Dilengkapi</div>
            <div className="kpi-value">{missingCount}</div>
          </div>
          <span className="kpi-arrow" aria-hidden="true">
            ↗
          </span>
        </div>
      </div>

      {summaryError ? (
        <div className="notice bad" role="alert">
          <span>{summaryError}</span>
        </div>
      ) : (
        <SummaryCard session={session} template={template} />
      )}

      <div className="bubble-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={Boolean(summaryError)}
          onClick={() => onRequestAction('pdf')}
        >
          <img
            src={assetUrl('assets/svg-icons/export-print.svg')}
            alt=""
            aria-hidden="true"
            className="btn-icon"
            style={{ filter: 'brightness(0) invert(1)' }}
          />
          <span>Cetak Ringkasan (PDF)</span>
        </button>
        <button
          type="button"
          className="btn btn-soft"
          disabled={Boolean(summaryError)}
          onClick={() => onRequestAction('txt')}
        >
          Unduh (.TXT)
        </button>
        <button
          type="button"
          className="btn btn-soft"
          disabled={Boolean(summaryError)}
          onClick={() => onRequestAction('share')}
        >
          Bagikan / Salin
        </button>
      </div>

      {noticeText && (
        <div className="notice good" role="status">
          <span>{noticeText}</span>
        </div>
      )}

      {!isVisitor && (
        <div className="mt-12">
          <button
            type="button"
            className="btn btn-danger"
            disabled={Boolean(summaryError)}
            onClick={() => onRequestAction('finish-service')}
          >
            Akhiri Sesi &amp; Hapus Data Sementara
          </button>
        </div>
      )}
    </div>
  );
}
