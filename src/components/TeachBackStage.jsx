import { assetUrl } from '../data/templates';

export default function TeachBackStage({
  session,
  template,
  onUpdate,
  viewerRole = 'staff',
}) {
  const isVisitor = viewerRole === 'visitor';
  const missingDocs = template.documents.filter((_, index) => session.docs[index] === 'missing');
  const ready = Boolean(session.teach.documents.trim() && session.teach.next.trim());

  function updateAnswer(key, value) {
    onUpdate((old) => ({
      ...old,
      teach: { ...old.teach, [key]: value, discussed: false, matched: false },
    }));
  }

  function toggleConfirm(key, checked) {
    if (!ready || isVisitor) return;
    onUpdate((old) => ({
      ...old,
      teach: { ...old.teach, [key]: checked },
    }));
  }

  return (
    <div className="stack">
      <div className="os-widget-bar" style={{ marginBottom: 0 }}>
        <span className="os-dots" aria-hidden="true">
          <span className="os-dot red" />
          <span className="os-dot amber" />
          <span className="os-dot sage" />
        </span>
        <span className="os-code">STG-04 · TEACH-BACK</span>
      </div>

      <div className="stage-head" style={{ marginBottom: 0 }}>
        <div>
          <h2>4. Verifikasi Pemahaman (Teach-Back)</h2>
          <p>
            {isVisitor
              ? 'Tuliskan kembali langkah berikutnya dengan kata-kata Anda sendiri untuk memastikan semuanya sudah sesuai.'
              : 'Minta pengunjung menuliskan ulang langkah berikutnya di HP mereka, lalu verifikasi kesesuaiannya.'}
          </p>
        </div>
        <img
          src={assetUrl('assets/svg-icons/teach-back.svg')}
          alt=""
          aria-hidden="true"
          style={{ width: 32, height: 32 }}
        />
      </div>

      <section className="scholar-card">
        <img
          src={assetUrl('assets/characters/frog_02_scholar_guide.webp')}
          alt="Maskot cendekia pemandu ringkasan resmi"
        />
        <div className="stack" style={{ gap: 4 }}>
          <span className="badge good" style={{ width: 'fit-content' }}>
            Rujukan Resmi Template
          </span>
          <p style={{ fontSize: '0.86rem' }}>
            <strong>Dokumen kurang:</strong>{' '}
            {missingDocs.length > 0 ? missingDocs.join(', ') : 'Tidak ada dokumen yang kurang.'}
          </p>
          <p style={{ fontSize: '0.86rem' }}>
            <strong>Waktu:</strong> {template.when}
          </p>
          <p style={{ fontSize: '0.86rem' }}>
            <strong>Lokasi:</strong> {template.where}
          </p>
        </div>
      </section>

      <div>
        <label className="field-label" htmlFor="teach-docs-input">
          1. Dokumen apa saja yang masih perlu dilengkapi?
        </label>
        <textarea
          id="teach-docs-input"
          rows={2}
          value={session.teach.documents}
          placeholder='Contoh: "Surat pengantar RT/RW dan foto rumah", atau "Semua lengkap".'
          onChange={(e) => updateAnswer('documents', e.target.value)}
        />
      </div>

      <div>
        <label className="field-label" htmlFor="teach-next-input">
          2. Kapan dan ke mana dokumen harus diserahkan kembali?
        </label>
        <textarea
          id="teach-next-input"
          rows={2}
          value={session.teach.next}
          placeholder="Tuliskan hari, jam, dan nama loket penyerahan..."
          onChange={(e) => updateAnswer('next', e.target.value)}
        />
      </div>

      {isVisitor ? (
        <div className="notice">
          <span>
            {session.teach.discussed && session.teach.matched
              ? '✓ Petugas telah mengonfirmasi bahwa pemahaman Anda sesuai dengan template resmi.'
              : 'Menunggu petugas memeriksa dan mengonfirmasi jawaban Anda...'}
          </span>
        </div>
      ) : (
        <fieldset disabled={!ready} className="stack">
          <legend>Konfirmasi Petugas</legend>
          <label className="choice-card" htmlFor="confirm-discussed">
            <input
              id="confirm-discussed"
              type="checkbox"
              checked={session.teach.discussed}
              onChange={(e) => toggleConfirm('discussed', e.target.checked)}
            />
            <span>
              <strong>Sudah didiskusikan bersama pengunjung</strong>
            </span>
          </label>
          <label className="choice-card" htmlFor="confirm-matched">
            <input
              id="confirm-matched"
              type="checkbox"
              checked={session.teach.matched}
              onChange={(e) => toggleConfirm('matched', e.target.checked)}
            />
            <span>
              <strong>Sudah dicocokkan dengan template resmi layanan</strong>
            </span>
          </label>
        </fieldset>
      )}

      {!ready && (
        <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
          Kedua jawaban pengunjung wajib diisi sebelum petugas memberi konfirmasi.
        </p>
      )}
    </div>
  );
}
