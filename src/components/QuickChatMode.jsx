import {
  DAILY_CONTEXTS,
  assetUrl,
  dailyCompletionReason,
  invalidateTeach,
} from '../data/templates';
import ConversationStage from './ConversationStage';

export default function QuickChatMode({
  session,
  contextId,
  onSelectContext,
  onUpdate,
  onSaveChat,
  onFinish,
  onBackToService,
}) {
  const preset =
    DAILY_CONTEXTS.find((item) => item.id === contextId) ||
    DAILY_CONTEXTS.find((item) => item.id === 'general');
  const agreement = session.agreement || { text: '', confirmed: false };
  const reason = dailyCompletionReason(session);

  const isBobaContext = preset.id === 'cashier' || preset.id === 'transport';
  const companionImage = isBobaContext
    ? assetUrl('assets/characters/frog_08_drinking_boba.webp')
    : assetUrl('assets/characters/frog_06_sipping_juice.webp');

  return (
    <section className="bento-card stack" aria-labelledby="quick-chat-title">
      <div className="os-widget-bar" style={{ marginBottom: 0 }}>
        <span className="os-dots" aria-hidden="true">
          <span className="os-dot red" />
          <span className="os-dot amber" />
          <span className="os-dot sage" />
        </span>
        <span className="os-code">HARIAN · OBROLAN CEPAT</span>
      </div>

      <div className="stage-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="badge warn" style={{ marginBottom: 6 }}>
            Mode Tambahan Opsional (Tanpa Template Layanan)
          </span>
          <h2 id="quick-chat-title">Percakapan Cepat</h2>
          <p>Komunikasi dua arah singkat via suara live atau ketik, plus catatan kesepakatan.</p>
        </div>
        <button type="button" className="btn btn-sm btn-soft" onClick={onBackToService}>
          ← Layanan Loket Utama
        </button>
      </div>

      <div className="squircle-bento-row">
        <fieldset>
          <legend>Konteks Obrolan Cepat</legend>
          <div className="squircle-grid">
            {DAILY_CONTEXTS.map((item) => {
              const active = item.id === preset.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`squircle-tile ${active ? 'active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onSelectContext(item.id)}
                >
                  <span>{item.label}</span>
                  <span style={{ fontSize: '0.72rem', opacity: active ? 0.9 : 0.7 }}>
                    {active ? 'Aktif ↗' : 'Pilih'}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="companion-cutout-card">
          <img src={companionImage} alt="" aria-hidden="true" />
          <div style={{ minWidth: 0 }}>
            <span className="badge sage">{preset.label}</span>
            <p style={{ fontSize: '0.82rem', marginTop: 6, color: 'var(--ink-secondary)' }}>
              <strong>Contoh frasa siap pakai:</strong> “{preset.sample}”
            </p>
          </div>
        </div>
      </div>

      <ConversationStage
        session={session}
        onUpdate={onUpdate}
        variant="daily"
        presetSample={preset.sample}
      />

      <section className="scholar-card" aria-labelledby="quick-agreement-title">
        <img src={assetUrl('assets/characters/frog_06_sipping_juice.webp')} alt="" aria-hidden="true" />
        <div className="stack" style={{ flex: 1, minWidth: 0 }}>
          <h3 id="quick-agreement-title">Catat Kesepakatan Singkat (Opsional)</h3>
          <textarea
            aria-label="Catatan kesepakatan bersama"
            rows={2}
            value={agreement.text}
            placeholder="Contoh: Saya ambil pesanan pukul 15.00 di meja kasir."
            onChange={(e) =>
              onUpdate((old) =>
                invalidateTeach(old, {
                  agreement: { text: e.target.value, confirmed: false },
                }),
              )
            }
          />
          <label className="choice-card" htmlFor="daily-agree-check">
            <input
              id="daily-agree-check"
              type="checkbox"
              disabled={!agreement.text.trim()}
              checked={agreement.confirmed}
              onChange={(e) =>
                onUpdate((old) => ({
                  ...old,
                  agreement: {
                    ...old.agreement,
                    confirmed: e.target.checked && Boolean(old.agreement?.text.trim()),
                  },
                }))
              }
            />
            <span>
              <strong>Kami sudah membaca dan menyepakati catatan ini.</strong>
            </span>
          </label>
        </div>
      </section>

      {reason && (
        <div className="notice warn" role="status">
          <span>{reason}</span>
        </div>
      )}

      <div className="bubble-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={Boolean(reason)}
          onClick={onFinish}
        >
          Selesai &amp; Hapus Sesi
        </button>

        {session.messages.length > 0 && (
          <button type="button" className="btn btn-soft" onClick={onSaveChat}>
            Simpan Percakapan (.TXT)
          </button>
        )}
      </div>
    </section>
  );
}
