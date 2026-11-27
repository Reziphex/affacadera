const COPY = {
  clear: [
    'Hapus Data Sesi Sekarang?',
    'Pesan, catatan dokumen, dan isian verifikasi di sesi ini akan dihapus. Salinan yang sudah dicetak atau diunduh tetap tersimpan.',
    'Hapus Data Sesi',
    true,
  ],
  pdf: [
    'Izin Mencetak Ringkasan (PDF)',
    'Pastikan pengunjung setuju mencetak atau menyimpan berkas PDF ringkasan loket ini.',
    'Pengunjung Setuju & Cetak (PDF)',
    false,
  ],
  print: [
    'Izin Mencetak Ringkasan',
    'Pastikan pengunjung setuju untuk mencetak ringkasan loket, lalu serahkan hasil cetak kepada pengunjung.',
    'Pengunjung Setuju & Cetak',
    false,
  ],
  txt: [
    'Izin Mengunduh Ringkasan (.TXT)',
    'Pastikan pengunjung setuju menyimpan berkas ringkasan pada perangkat ini. Berkas unduhan tetap ada setelah sesi dihapus.',
    'Pengunjung Setuju & Unduh',
    false,
  ],
  share: [
    'Izin Membagikan / Menyalin Ringkasan',
    'Pastikan pengunjung setuju membagikan atau menyalin ringkasan hasil verifikasi loket ini.',
    'Pengunjung Setuju & Bagikan',
    false,
  ],
  chat: [
    'Simpan Percakapan Cepat (.TXT)?',
    'Pastikan kedua pihak setuju menyimpan catatan obrolan ke perangkat ini.',
    'Setuju & Simpan (.TXT)',
    false,
  ],
  switchToDaily: [
    'Beralih ke Percakapan Cepat?',
    'Data sesi layanan saat ini akan dibersihkan terlebih dahulu sebelum membuka mode Percakapan Cepat.',
    'Hapus & Buka Percakapan Cepat',
    true,
  ],
  switchToService: [
    'Kembali ke Layanan & Urus Dokumen?',
    'Pesan di Percakapan Cepat akan dibersihkan sebelum kembali ke mode layanan loket utama.',
    'Hapus & Kembali ke Layanan',
    true,
  ],
};

const VISITOR_COPY = {
  pdf: [
    'Cetak Ringkasan Resmi (PDF)',
    'Berkas PDF ringkasan hasil verifikasi loket akan diunduh ke perangkat Anda dan tetap tersimpan setelah sesi ditutup.',
    'Cetak Ringkasan (PDF)',
    false,
  ],
  txt: [
    'Unduh Ringkasan (.TXT)',
    'Simpan salinan teks ringkasan layanan ke perangkat Anda. Berkas tetap ada setelah sesi dihapus.',
    'Unduh (.TXT)',
    false,
  ],
  share: [
    'Bagikan / Salin Ringkasan',
    'Bagikan atau salin teks ringkasan hasil verifikasi loket ini dari perangkat Anda.',
    'Bagikan / Salin',
    false,
  ],
};

export default function PermissionModal({ pending, role = 'staff', onCancel, onConfirm }) {
  if (!pending) return null;
  const key =
    pending === 'finish-daily' || pending === 'finish-service' ? 'clear' : pending;
  const entry = (role === 'visitor' && VISITOR_COPY[key]) || COPY[key];
  if (!entry) return null;

  const [title, desc, cta, isDanger] = entry;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="perm-title"
      aria-describedby="perm-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="modal-card">
        <h2 id="perm-title">{title}</h2>
        <p id="perm-desc" style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
          {desc}
        </p>
        <div className="bubble-actions" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-soft" onClick={onCancel}>
            Batal
          </button>
          <button
            type="button"
            className={`btn ${isDanger ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
          >
            {cta}
          </button>
        </div>
      </div>
    </div>
  );
}
