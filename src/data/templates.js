export const SIMULATION_BANNER =
  'PROTOTIPE SIMULASI – DATA PERCAKAPAN BERSIFAT SEMENTARA & TIDAK DISIMPAN PERMANEN';

export const SCOPE_NOTE =
  'Sistem hanya mencatat kelengkapan dokumen berdasarkan template, tidak menentukan kelayakan atau persetujuan bantuan.';

export function assetUrl(relativePath) {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relativePath.replace(/^\/+/, '')}`;
}

export const SERVICE_STEPS = [
  { id: 1, short: 'Template', title: 'Validasi Template & Preferensi' },
  { id: 2, short: 'Obrolan', title: 'Percakapan Dua Arah' },
  { id: 3, short: 'Dokumen', title: 'Cek Kelengkapan Dokumen' },
  { id: 4, short: 'Verifikasi', title: 'Verifikasi Pemahaman' },
  { id: 5, short: 'Ringkasan', title: 'Ringkasan & Bawa Pulang' },
];

export const TEMPLATES = [
  {
    id: 'pangan-kesehatan',
    title: 'Bantuan Sosial Warga',
    version: 'v2.1',
    owner: 'Dinas Sosial Kel. Sukamaju',
    approved: '2026-11-15',
    reviewed: '2026-11-15',
    reviewBy: '2027-02-15',
    documents: [
      'e-KTP Asli & Fotokopi',
      'Kartu Keluarga Terbaru',
      'Surat Keterangan Tidak Mampu dari RT/RW',
      'Foto Kondisi Rumah',
    ],
    when: 'Hari kerja berikutnya (Senin–Jumat), pukul 08.00–12.00 WIB.',
    where: 'Loket Bantuan Warga, Kantor Kelurahan Sukamaju.',
  },
  {
    id: 'pendidikan',
    title: 'Program Bantuan Pendidikan',
    version: 'v1.0',
    owner: 'Dinas Sosial Kel. Sukamaju',
    approved: '2025-01-10',
    reviewed: '2025-01-10',
    reviewBy: '2026-01-10',
    documents: [
      'Kartu Keluarga Terbaru',
      'Surat Keterangan Aktif Sekolah',
      'Surat Keterangan Tidak Mampu dari RT/RW',
    ],
    when: 'Hari kerja berikutnya (Senin–Jumat), pukul 08.00–12.00 WIB.',
    where: 'Loket Bantuan Warga, Kantor Kelurahan Sukamaju.',
  },
];

export const DOC_STATES = [
  { id: 'complete', label: 'Lengkap', tone: 'good', icon: 'doc-complete.svg' },
  { id: 'missing', label: 'Kurang', tone: 'bad', icon: 'doc-missing.svg' },
  { id: 'na', label: 'Tidak Berlaku', tone: 'neutral', icon: 'doc-na.svg' },
  { id: 'unclear', label: 'Belum Jelas', tone: 'warn', icon: 'doc-unclear.svg' },
];

export const COMM_PREFS = [
  {
    id: 'stt',
    title: 'Teks + Suara Petugas Live (Web Speech id-ID)',
    desc: 'Ucapan petugas langsung tertulis ke chat melalui mikrofon; pengunjung membalas lewat ketik atau tombol cepat.',
  },
  {
    id: 'typed',
    title: 'Mode Ketik Langsung (Tanpa Suara)',
    desc: 'Petugas dan pengunjung bergantian mengetik di layar yang sama (cocok saat loket bising atau mic tidak tersedia).',
  },
  {
    id: 'bisindo',
    title: 'Rujuk ke Pendamping BISINDO / Juru Bahasa Isyarat',
    desc: 'Affacadera melengkapi—bukan menggantikan—BISINDO. Pilih opsi ini jika pengunjung lebih nyaman memakai bahasa isyarat.',
  },
];

export const STAFF_PRESETS = [
  'Selamat datang. Mari kita periksa dokumen pendaftaran bantuan yang sudah Anda bawa.',
  'Fotokopi e-KTP dan Kartu Keluarga sudah sesuai. Masih kurang surat pengantar RT/RW.',
  'Dokumen susulan bisa dibawa Senin–Jumat pukul 08.00–12.00 WIB ke Loket Bantuan Warga.',
];

export const VISITOR_QUICK_REPLIES = [
  'Saya sudah bawa e-KTP dan KK',
  'Saya belum paham syarat bagian ini',
  'Bisa tolong jelaskan ulang pelan-pelan?',
  'Baik, saya mengerti langkah berikutnya',
];

export const STAGE_VISITOR_QUICK_REPLIES = {
  2: VISITOR_QUICK_REPLIES,
  3: [
    'Apakah boleh pakai fotokopi dulu?',
    'Surat pengantar RT/RW sedang diurus',
    'Dokumen ini sudah saya bawa',
    'Bisa jelaskan ulang syarat dokumen ini?',
  ],
  4: [
    'Apakah catatan ringkasan saya sudah tepat?',
    'Kapan batas waktu penyerahan dokumen susulan?',
    'Nanti diserahkan ke loket sebelah mana?',
    'Baik, saya sudah paham langkah berikutnya',
  ],
  5: [
    'Saya sudah cetak ringkasan PDF di HP saya',
    'Bisa bantu cetak ringkasan PDF juga?',
    'Terima kasih atas bantuannya',
  ],
};

export function getVisitorQuickReplies(step = 2) {
  if (step >= 5) return STAGE_VISITOR_QUICK_REPLIES[5];
  if (step === 4) return STAGE_VISITOR_QUICK_REPLIES[4];
  if (step === 3) return STAGE_VISITOR_QUICK_REPLIES[3];
  return VISITOR_QUICK_REPLIES;
}

export const DAILY_CONTEXTS = [
  {
    id: 'cashier',
    label: 'Belanja / Kasir',
    sample: 'Total belanjanya dua puluh lima ribu rupiah. Bisa bayar tunai atau dengan kode QR.',
  },
  {
    id: 'clinic',
    label: 'Klinik / Apotek',
    sample: 'Baik. Silakan tunggu nomor antrean Anda muncul di layar.',
  },
  {
    id: 'transport',
    label: 'Tanya Arah / Transportasi',
    sample: 'Halte ada di depan pintu keluar. Jalan lurus, lalu belok kiri setelah lobi.',
  },
  {
    id: 'general',
    label: 'Obrolan Umum',
    sample: 'Mari bertemu di lobi pukul tiga sore. Apakah waktunya cocok?',
  },
];

export const DAILY_QUICK_REPLIES = [
  'Halo, saya Tuli. Bisa kita komunikasi lewat teks di sini?',
  'Tolong bicara satu per satu ya',
  'Bisa tolong ulangi bagian terakhir?',
  'Terima kasih, saya sudah paham',
];

export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function templateStatus(template, now = new Date()) {
  if (!template?.approved || !template?.reviewBy) return 'pending';
  const today = localDateKey(now);
  if (today > template.reviewBy) return 'expired';
  return today < template.approved ? 'pending' : 'valid';
}

export function formatDate(dateKey) {
  if (!dateKey) return '—';
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
  }).format(new Date(year, month - 1, day));
}

export function createSession() {
  return {
    step: 1,
    mode: '',
    templateId: 'pangan-kesehatan',
    consent: false,
    messages: [],
    docs: {},
    docQuestions: {},
    teach: { documents: '', next: '', discussed: false, matched: false },
    agreement: { text: '', confirmed: false },
  };
}

export function invalidateTeach(session, updates = {}) {
  return {
    ...session,
    ...updates,
    teach: { ...session.teach, discussed: false, matched: false },
  };
}

export function validateGate(session, targetStep = session.step) {
  const template = TEMPLATES.find((item) => item.id === session.templateId);
  if (!template) return 'Pilih template layanan terlebih dahulu.';
  const status = templateStatus(template);
  if (status === 'expired') {
    return 'Batas peninjauan template sudah lewat. Pemilik layanan perlu memperbaruinya sebelum sesi dapat dilanjutkan.';
  }
  if (status === 'pending') {
    return 'Template belum berlaku. Pilih template yang sudah disetujui dan masih berlaku.';
  }
  if (!session.mode) return 'Tanyakan dan pilih preferensi komunikasi bersama pengunjung.';
  if (session.mode === 'bisindo') {
    return 'Sesi dirujuk ke pendamping BISINDO / juru bahasa isyarat. Pilih mode teks jika pengunjung ingin melanjutkan lewat Affacadera.';
  }
  if (!session.consent) return 'Centang persetujuan pengunjung untuk komunikasi tertulis sebelum memulai.';
  if (targetStep <= 1) return '';

  if (session.messages.some((item) => item.flag === 'open' || item.flag === 'corrected')) {
    return 'Selesaikan pesan yang ditandai belum jelas. Petugas mengirim penjelasan ulang lalu pengunjung mengetuk "Sudah Jelas".';
  }
  if (!['staff', 'visitor'].every((role) => session.messages.some((item) => item.role === role))) {
    return 'Kirim minimal satu pesan dari Petugas dan satu balasan dari Pengunjung.';
  }
  if (targetStep === 2) return '';

  for (const [index, title] of template.documents.entries()) {
    const state = session.docs[index];
    const question = session.docQuestions[index];
    if (!DOC_STATES.some((item) => item.id === state)) {
      return `Pilih status dokumen "${title}".`;
    }
    if (question?.status === 'open') {
      return `Tanggapi pertanyaan tentang "${title}" ("Sudah Dibahas" atau "Teruskan ke Atasan").`;
    }
    if (state === 'unclear' && !(question?.status === 'escalated' && question.text.trim())) {
      return `Catat hal yang perlu ditanyakan tentang "${title}", lalu teruskan ke atasan.`;
    }
    if (state !== 'unclear' && question?.status === 'escalated') {
      return `Sesuaikan status "${title}" agar selaras dengan pertanyaan yang diteruskan ke atasan.`;
    }
  }
  if (targetStep === 3) return '';

  if (!session.teach.documents.trim() || !session.teach.next.trim()) {
    return 'Pengunjung perlu menuliskan kedua ringkasan langkah berikutnya dengan kata-katanya sendiri.';
  }
  if (!session.teach.discussed || !session.teach.matched) {
    return 'Petugas perlu membahas jawaban bersama pengunjung dan mencocokkannya dengan template, lalu mencentang kedua konfirmasi.';
  }
  return '';
}

export function dailyCompletionReason(session) {
  const pending = session.messages.some(
    (message) => message.flag === 'open' || message.flag === 'corrected',
  );
  if (pending) return 'Minta lawan bicara menjelaskan pesan yang ditandai, lalu pilih "Sudah Jelas".';
  if (session.agreement?.text.trim() && !session.agreement.confirmed) {
    return 'Baca catatan kesepakatan bersama lawan bicara, lalu centang konfirmasi.';
  }
  return '';
}

export function buildSummaryText(session) {
  if (validateGate(session, 5)) return '';
  const template = TEMPLATES.find((item) => item.id === session.templateId);
  const documentLines = template.documents.map((title, index) => {
    const state = DOC_STATES.find((item) => item.id === session.docs[index]);
    return `- ${title} — ${state.label}`;
  });
  const escalations = template.documents.flatMap((title, index) => {
    const question = session.docQuestions[index];
    return question?.status === 'escalated' ? [`- ${title} — ${question.text.trim()}`] : [];
  });
  return [
    'AFFACADERA / RINGKASAN CEKLIS LAYANAN',
    SIMULATION_BANNER,
    '',
    template.title,
    `Template ${template.version} · Disetujui ${formatDate(template.approved)}`,
    `Pemilik template: ${template.owner}`,
    '',
    'STATUS DOKUMEN',
    ...documentLines,
    '',
    'LANGKAH BERIKUTNYA',
    `Waktu penyerahan: ${template.when}`,
    `Lokasi penyerahan: ${template.where}`,
    '',
    'PEMAHAMAN PENGUNJUNG YANG SUDAH DIVERIFIKASI',
    `Dokumen yang perlu dilengkapi: ${session.teach.documents.trim()}`,
    `Waktu dan lokasi menurut pengunjung: ${session.teach.next.trim()}`,
    'Jawaban telah dibahas bersama pengunjung dan dicocokkan dengan template.',
    '',
    'PERTANYAAN UNTUK KONFIRMASI ATASAN',
    ...(escalations.length ? escalations : ['Tidak ada.']),
    '',
    SCOPE_NOTE,
  ].join('\n');
}
