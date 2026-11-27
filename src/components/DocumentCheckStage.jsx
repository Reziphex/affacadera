import { useEffect, useRef, useState } from 'react';
import { DOC_STATES, SCOPE_NOTE, assetUrl, invalidateTeach } from '../data/templates';

const FILTERS = [
  { id: 'all', label: 'Semua' },
  { id: 'pending', label: 'Belum Dicek' },
  { id: 'missing', label: 'Kurang' },
  { id: 'complete', label: 'Lengkap' },
];

export default function DocumentCheckStage({
  session,
  template,
  onUpdate,
  viewerRole = 'staff',
}) {
  const [editingIdx, setEditingIdx] = useState(null);
  const [draftText, setDraftText] = useState('');
  const [filter, setFilter] = useState('all');
  const [flashedMap, setFlashedMap] = useState({});

  const prevDocsRef = useRef({ ...session.docs });
  const flashTimersRef = useRef({});

  useEffect(() => {
    const nextDocs = session.docs || {};
    const changed = [];
    template.documents.forEach((_, idx) => {
      if (nextDocs[idx] && nextDocs[idx] !== prevDocsRef.current[idx]) {
        changed.push(idx);
      }
    });
    prevDocsRef.current = { ...nextDocs };

    if (changed.length > 0) {
      setFlashedMap((prev) => {
        const updated = { ...prev };
        changed.forEach((idx) => {
          updated[idx] = true;
        });
        return updated;
      });
      changed.forEach((idx) => {
        if (flashTimersRef.current[idx]) window.clearTimeout(flashTimersRef.current[idx]);
        flashTimersRef.current[idx] = window.setTimeout(() => {
          setFlashedMap((prev) => {
            if (!prev[idx]) return prev;
            const copy = { ...prev };
            delete copy[idx];
            return copy;
          });
        }, 1300);
      });
    }
  }, [session.docs, template.documents]);

  useEffect(
    () => () => {
      Object.values(flashTimersRef.current).forEach((t) => window.clearTimeout(t));
    },
    [],
  );

  const isVisitor = viewerRole === 'visitor';
  const checkedCount = template.documents.filter((_, i) => Boolean(session.docs[i])).length;

  function markStatus(index, statusId) {
    if (isVisitor) return;
    onUpdate((old) =>
      invalidateTeach(old, {
        docs: { ...old.docs, [index]: statusId },
        docQuestions: {
          ...old.docQuestions,
          ...(old.docQuestions[index]?.status === 'escalated' && statusId !== 'unclear'
            ? { [index]: { ...old.docQuestions[index], status: 'open' } }
            : {}),
        },
      }),
    );
  }

  function saveQuestion(index, text, status) {
    onUpdate((old) =>
      invalidateTeach(old, {
        ...(status === 'escalated' ? { docs: { ...old.docs, [index]: 'unclear' } } : {}),
        docQuestions: {
          ...old.docQuestions,
          [index]: { text: text.trim(), status },
        },
      }),
    );
    setEditingIdx(null);
    setDraftText('');
  }

  const visibleEntries = template.documents
    .map((docTitle, index) => ({ docTitle, index, value: session.docs[index] }))
    .filter(({ value }) => {
      if (filter === 'pending') return !value;
      if (filter === 'missing') return value === 'missing' || value === 'unclear';
      if (filter === 'complete') return value === 'complete';
      return true;
    });

  return (
    <div className="stack">
      <div className="os-widget-bar" style={{ marginBottom: 0 }}>
        <span className="os-dots" aria-hidden="true">
          <span className="os-dot red" />
          <span className="os-dot amber" />
          <span className="os-dot sage" />
        </span>
        <span className="os-code">CEKLIS · {template.version}</span>
      </div>

      <div className="stage-head" style={{ marginBottom: 0 }}>
        <div>
          <h2>3. Cek Kelengkapan Dokumen</h2>
          <p>
            {isVisitor
              ? 'Lihat hasil pengecekan petugas secara langsung. Ketuk "Tanya / Koreksi Item" jika ada yang ingin ditanyakan.'
              : 'Petugas menandai status tiap syarat; pengunjung dapat bertanya atau mengoreksi item secara langsung.'}
          </p>
        </div>
        <span className="badge good">
          {checkedCount} / {template.documents.length} dicek
        </span>
      </div>

      <div className="chip-scroll" role="group" aria-label="Filter daftar dokumen">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`quick-chip ${filter === f.id ? 'active-chip' : ''}`}
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="notice">
        <span>{SCOPE_NOTE}</span>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="notice">
          <span>Tidak ada dokumen pada filter ini. Ketuk "Semua" untuk melihat seluruh daftar.</span>
        </div>
      ) : (
        visibleEntries.map(({ docTitle, index, value }) => {
          const question = session.docQuestions[index];
          const isEditing = editingIdx === index;
          const activeState = DOC_STATES.find((st) => st.id === value);

          return (
            <section
              key={docTitle}
              className={`doc-card ${
                flashedMap[index] ? `doc-just-updated tone-${activeState?.tone || 'good'}` : ''
              }`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h3 id={`doc-item-${index}`}>
                  {index + 1}. {docTitle}
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  {isVisitor && flashedMap[index] && (
                    <span className="badge good doc-live-tag">Baru diperbarui</span>
                  )}
                  {activeState ? (
                    <span className={`badge ${activeState.tone}`}>{activeState.label}</span>
                  ) : (
                    <span className="badge">Belum Dicek</span>
                  )}
                </div>
              </div>

              {!isVisitor && (
                <fieldset aria-labelledby={`doc-item-${index}`}>
                  <div className="status-grid">
                    {DOC_STATES.map((state) => (
                      <label
                        key={state.id}
                        className={`status-option ${state.tone} ${
                          value === state.id ? 'selected' : ''
                        }`}
                      >
                        <input
                          type="radio"
                          name={`doc-status-${index}`}
                          value={state.id}
                          checked={value === state.id}
                          onChange={() => markStatus(index, state.id)}
                        />
                        <img
                          src={assetUrl(`assets/svg-icons/${state.icon}`)}
                          alt=""
                          aria-hidden="true"
                          className="btn-icon"
                        />
                        <span>{state.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              {question && (
                <div className={`notice ${question.status === 'resolved' ? 'good' : 'warn'}`}>
                  <span>
                    <strong>
                      {
                        {
                          open: 'Pertanyaan Pengunjung',
                          resolved: 'Sudah Dibahas',
                          escalated: 'Diteruskan ke Atasan',
                        }[question.status]
                      }
                      :
                    </strong>{' '}
                    {question.text}
                  </span>
                </div>
              )}

              <div className="bubble-actions">
                {!isEditing && (
                  <button
                    type="button"
                    className="btn btn-sm btn-soft"
                    onClick={() => {
                      setEditingIdx(index);
                      setDraftText(question?.text || '');
                    }}
                  >
                    Tanya / Koreksi Item
                  </button>
                )}

                {!isVisitor && question?.status === 'open' && value !== 'unclear' && (
                  <button
                    type="button"
                    className="btn btn-sm btn-mint"
                    onClick={() => saveQuestion(index, question.text, 'resolved')}
                  >
                    ✓ Sudah Dibahas
                  </button>
                )}

                {!isVisitor && question?.status === 'open' && (
                  <button
                    type="button"
                    className="btn btn-sm btn-amber"
                    onClick={() => saveQuestion(index, question.text, 'escalated')}
                  >
                    Teruskan ke Atasan →
                  </button>
                )}
              </div>

              {isEditing && (
                <div className="stack">
                  <label className="field-label" htmlFor={`doc-q-${index}`}>
                    Pertanyaan atau koreksi pengunjung
                  </label>
                  <textarea
                    id={`doc-q-${index}`}
                    rows={2}
                    value={draftText}
                    placeholder="Contoh: Apakah surat RT harus dibawa yang asli atau boleh fotokopi?"
                    onChange={(e) => setDraftText(e.target.value)}
                  />
                  <div className="bubble-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={!draftText.trim()}
                      onClick={() => saveQuestion(index, draftText, 'open')}
                    >
                      Kirim Pertanyaan
                    </button>
                    {!isVisitor && (
                      <button
                        type="button"
                        className="btn btn-sm btn-amber"
                        disabled={!draftText.trim()}
                        onClick={() => saveQuestion(index, draftText, 'escalated')}
                      >
                        Teruskan ke Atasan
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => {
                        setEditingIdx(null);
                        setDraftText('');
                      }}
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
