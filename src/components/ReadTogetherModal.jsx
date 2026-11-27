import { useState } from 'react';

export default function ReadTogetherModal({ message, onClose }) {
  const [flipped, setFlipped] = useState(false);

  if (!message) return null;

  const speaker = message.role === 'staff' ? 'PETUGAS' : 'PENGUNJUNG';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="read-together-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="stage-head" style={{ marginBottom: 0 }}>
          <div>
            <h2 id="read-together-title">Layar Baca Bersama</h2>
            <p>Pesan dari {speaker} — perbesar atau putar 180° untuk lawan bicara di depan Anda.</p>
          </div>
          <button type="button" className="btn btn-sm btn-soft" onClick={() => setFlipped((v) => !v)}>
            {flipped ? 'Normal' : 'Putar 180°'}
          </button>
        </div>

        <div className={`read-together-body ${flipped ? 'flipped' : ''}`}>{message.text}</div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Tutup Layar Baca
          </button>
        </div>
      </div>
    </div>
  );
}
