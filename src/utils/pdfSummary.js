import {
  DOC_STATES,
  SCOPE_NOTE,
  SIMULATION_BANNER,
  formatDate,
  localDateKey,
} from '../data/templates';

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 40;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const BOTTOM_LIMIT = 60;

const WIN_ANSI_MAP = {
  0x2013: 0x96, // en-dash
  0x2014: 0x97, // em-dash
  0x2018: 0x91, // left single quote
  0x2019: 0x92, // right single quote
  0x201c: 0x93, // left double quote
  0x201d: 0x94, // right double quote
  0x2022: 0x95, // bullet
};

const TEXT_REPLACEMENTS = {
  '✓': '[OK]',
  '✔': '[OK]',
  '⚠': '[!]',
  '→': '->',
  '←': '<-',
  '…': '...',
};

function sanitizeForPdf(raw) {
  const input = String(raw ?? '').replace(/[✓✔⚠→←…]/g, (ch) => TEXT_REPLACEMENTS[ch] || '');
  let out = '';
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    if (ch === '\\' || ch === '(' || ch === ')') {
      out += `\\${ch}`;
    } else if (code >= 0x20 && code <= 0x7e) {
      out += ch;
    } else if (WIN_ANSI_MAP[code]) {
      out += `\\${WIN_ANSI_MAP[code].toString(8).padStart(3, '0')}`;
    } else if (code >= 0xa0 && code <= 0xff) {
      out += `\\${code.toString(8).padStart(3, '0')}`;
    } else if (ch === '\t') {
      out += '  ';
    } else {
      out += ' ';
    }
  }
  return out;
}

function wrapText(rawText, maxChars = 84) {
  const clean = String(rawText ?? '')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!clean) return ['—'];

  const lines = [];
  for (const paragraph of clean.split('\n')) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      if (word.length > maxChars) {
        if (current) {
          lines.push(current);
          current = '';
        }
        for (let i = 0; i < word.length; i += maxChars) {
          lines.push(word.slice(i, i + maxChars));
        }
      } else if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ` ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : ['—'];
}

function rgb([r, g, b]) {
  return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)}`;
}

const COLORS = {
  hudBg: [18, 45, 32],
  hudInk: [243, 248, 245],
  jade: [31, 94, 59],
  jadeSoft: [237, 245, 240],
  jadeBorder: [173, 204, 186],
  ink: [20, 40, 29],
  muted: [67, 92, 78],
  white: [255, 255, 255],
  goodBg: [216, 243, 220],
  goodInk: [22, 70, 43],
  badBg: [255, 228, 230],
  badInk: [159, 18, 57],
  warnBg: [254, 243, 199],
  warnInk: [146, 64, 14],
  neutralBg: [241, 245, 242],
  neutralInk: [55, 75, 65],
};

function badgeColors(tone) {
  if (tone === 'good') return { bg: COLORS.goodBg, fg: COLORS.goodInk };
  if (tone === 'bad') return { bg: COLORS.badBg, fg: COLORS.badInk };
  if (tone === 'warn') return { bg: COLORS.warnBg, fg: COLORS.warnInk };
  return { bg: COLORS.neutralBg, fg: COLORS.neutralInk };
}

export function buildSummaryPdfString(session, template) {
  const safeTemplate = template || {
    title: 'Ringkasan Layanan Affacadera',
    version: 'v1.0',
    owner: 'Petugas Loket',
    approved: localDateKey(),
    documents: [],
    when: '—',
    where: '—',
  };
  const safeSession = session || {
    docs: {},
    docQuestions: {},
    teach: { documents: '', next: '' },
  };

  const docsList = safeTemplate.documents || [];
  const completeCount = docsList.filter((_, i) => safeSession.docs?.[i] === 'complete').length;
  const missingCount = docsList.filter((_, i) => safeSession.docs?.[i] === 'missing').length;
  const escalations = Object.entries(safeSession.docQuestions || {}).filter(
    ([, q]) => q?.status === 'escalated',
  );

  const pages = [];
  let ops = [];
  let y = PAGE_H - 36;

  function pushRect(x, bottomY, w, h, fillRgb, strokeRgb = null, lineWidth = 0.8) {
    ops.push('q');
    ops.push(`${rgb(fillRgb)} rg`);
    if (strokeRgb) {
      ops.push(`${lineWidth} w`);
      ops.push(`${rgb(strokeRgb)} RG`);
    }
    ops.push(`${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`);
    ops.push(strokeRgb ? 'B' : 'f');
    ops.push('Q');
  }

  function pushText(text, x, baselineY, { font = 'F1', size = 10, color = COLORS.ink } = {}) {
    ops.push('BT');
    ops.push(`/${font} ${size} Tf`);
    ops.push(`${rgb(color)} rg`);
    ops.push(`1 0 0 1 ${x.toFixed(2)} ${baselineY.toFixed(2)} Tm`);
    ops.push(`(${sanitizeForPdf(text)}) Tj`);
    ops.push('ET');
  }

  function drawBanner(isContinuation = false) {
    // Top HUD simulation strip
    pushRect(0, PAGE_H - 24, PAGE_W, 24, COLORS.hudBg);
    const bannerLabel = isContinuation
      ? `AFFACADERA - LANJUTAN RINGKASAN LAYANAN (${safeTemplate.title})`
      : SIMULATION_BANNER;
    pushText(bannerLabel, MARGIN_X, PAGE_H - 15.5, {
      font: 'F2',
      size: 7.4,
      color: COLORS.hudInk,
    });
  }

  function startNewPage() {
    if (ops.length > 0) {
      pages.push(ops.join('\n'));
    }
    ops = [];
    drawBanner(true);
    y = PAGE_H - 46;
  }

  function ensureSpace(heightNeeded) {
    if (y - heightNeeded < BOTTOM_LIMIT) {
      startNewPage();
    }
  }

  // --- Page 1 Top Header ---
  drawBanner(false);
  y = PAGE_H - 38;

  const headerH = 74;
  pushRect(MARGIN_X, y - headerH, CONTENT_W, headerH, COLORS.jadeSoft, COLORS.jadeBorder, 1);
  pushRect(MARGIN_X, y - headerH, 6, headerH, COLORS.jade);
  pushText('AFFACADERA · RINGKASAN LAYANAN TERVERIFIKASI', MARGIN_X + 16, y - 18, {
    font: 'F2',
    size: 8.5,
    color: COLORS.jade,
  });
  pushText(safeTemplate.title, MARGIN_X + 16, y - 36, {
    font: 'F2',
    size: 15,
    color: COLORS.ink,
  });
  pushText(
    `Template ${safeTemplate.version} · Disetujui ${formatDate(safeTemplate.approved)} · ${safeTemplate.owner}`,
    MARGIN_X + 16,
    y - 51,
    { font: 'F1', size: 8.5, color: COLORS.muted },
  );
  pushText(`Tanggal Cetak: ${formatDate(localDateKey())}`, MARGIN_X + 16, y - 64, {
    font: 'F1',
    size: 8.2,
    color: COLORS.muted,
  });
  y -= headerH + 14;

  // --- KPI Pair ---
  const kpiW = (CONTENT_W - 12) / 2;
  const kpiH = 44;
  pushRect(MARGIN_X, y - kpiH, kpiW, kpiH, COLORS.white, COLORS.jadeBorder, 0.9);
  pushText('DOKUMEN LENGKAP', MARGIN_X + 12, y - 16, {
    font: 'F2',
    size: 7.5,
    color: COLORS.muted,
  });
  pushText(`${completeCount} dari ${docsList.length} syarat`, MARGIN_X + 12, y - 33, {
    font: 'F2',
    size: 13,
    color: COLORS.jade,
  });

  const kpiRightX = MARGIN_X + kpiW + 12;
  pushRect(kpiRightX, y - kpiH, kpiW, kpiH, COLORS.white, COLORS.jadeBorder, 0.9);
  pushText('PERLU DILENGKAPI', kpiRightX + 12, y - 16, {
    font: 'F2',
    size: 7.5,
    color: COLORS.muted,
  });
  pushText(`${missingCount} dokumen`, kpiRightX + 12, y - 33, {
    font: 'F2',
    size: 13,
    color: missingCount > 0 ? COLORS.badInk : COLORS.ink,
  });
  y -= kpiH + 16;

  // --- Section 1: Checklist Status Dokumen ---
  function drawSectionTitle(title) {
    ensureSpace(28);
    pushText(title, MARGIN_X, y - 12, { font: 'F2', size: 9.5, color: COLORS.jade });
    pushRect(MARGIN_X, y - 17, CONTENT_W, 1, COLORS.jadeBorder);
    y -= 24;
  }

  drawSectionTitle('1. STATUS KELENGKAPAN DOKUMEN');
  docsList.forEach((docTitle, idx) => {
    const stateId = safeSession.docs?.[idx];
    const state = DOC_STATES.find((s) => s.id === stateId);
    const label = state ? state.label : 'Belum Dicek';
    const colors = badgeColors(state?.tone || 'neutral');
    const wrapped = wrapText(`${idx + 1}. ${docTitle}`, 56);
    const rowH = Math.max(26, 12 + wrapped.length * 13);

    ensureSpace(rowH + 6);
    pushRect(MARGIN_X, y - rowH, CONTENT_W, rowH, COLORS.white, COLORS.jadeBorder, 0.7);
    wrapped.forEach((line, lineIdx) => {
      pushText(line, MARGIN_X + 10, y - 16 - lineIdx * 13, {
        font: lineIdx === 0 ? 'F2' : 'F1',
        size: 9.2,
        color: COLORS.ink,
      });
    });

    const badgeW = 92;
    const badgeH = 16;
    const badgeX = MARGIN_X + CONTENT_W - badgeW - 8;
    const badgeY = y - rowH / 2 - badgeH / 2;
    pushRect(badgeX, badgeY, badgeW, badgeH, colors.bg);
    pushText(label.toUpperCase(), badgeX + 7, badgeY + 5, {
      font: 'F2',
      size: 7.3,
      color: colors.fg,
    });

    y -= rowH + 5;
  });
  y -= 8;

  // --- Section 2: Langkah Berikutnya ---
  function drawInfoBox(sectionTitle, pairs) {
    drawSectionTitle(sectionTitle);
    const prepared = pairs.map(({ label, value }) => ({
      label,
      lines: wrapText(value, 76),
    }));
    const totalLines = prepared.reduce((acc, item) => acc + item.lines.length + 1, 0);
    const boxH = 16 + totalLines * 12.5 + 8;

    ensureSpace(boxH + 6);
    pushRect(MARGIN_X, y - boxH, CONTENT_W, boxH, COLORS.jadeSoft, COLORS.jadeBorder, 0.8);
    let cy = y - 16;
    prepared.forEach(({ label, lines }) => {
      pushText(label, MARGIN_X + 12, cy, { font: 'F2', size: 8.6, color: COLORS.jade });
      cy -= 12.5;
      lines.forEach((line) => {
        pushText(line, MARGIN_X + 12, cy, { font: 'F1', size: 9, color: COLORS.ink });
        cy -= 12.5;
      });
      cy -= 3;
    });
    y -= boxH + 12;
  }

  drawInfoBox('2. LANGKAH BERIKUTNYA', [
    { label: 'Waktu Penyerahan:', value: safeTemplate.when },
    { label: 'Lokasi Penyerahan:', value: safeTemplate.where },
  ]);

  // --- Section 3: Teach-back Pengunjung ---
  drawInfoBox('3. PEMAHAMAN PENGUNJUNG YANG TELAH DIVERIFIKASI', [
    {
      label: 'Dokumen yang perlu dilengkapi (kata pengunjung):',
      value: safeSession.teach?.documents?.trim() || '—',
    },
    {
      label: 'Waktu & lokasi menurut pengunjung:',
      value: safeSession.teach?.next?.trim() || '—',
    },
  ]);

  // --- Section 4: Escalations ---
  const escalationPairs =
    escalations.length > 0
      ? escalations.map(([idx, q]) => ({
          label: `${safeTemplate.documents[Number(idx)] || `Dokumen #${Number(idx) + 1}`}:`,
          value: q.text?.trim() || '—',
        }))
      : [{ label: 'Status Konfirmasi Atasan:', value: 'Tidak ada item yang diteruskan.' }];
  drawInfoBox('4. CATATAN KONFIRMASI ATASAN', escalationPairs);

  // --- Footer Scope & Privacy Note ---
  const scopeLines = wrapText(
    `${SCOPE_NOTE} Dokumen PDF ini dibuat langsung di perangkat saat sesi masih aktif; transkrip obrolan sementara tidak disimpan ke server.`,
    84,
  );
  const footH = 14 + scopeLines.length * 11;
  ensureSpace(footH + 8);
  pushRect(MARGIN_X, y - footH, CONTENT_W, footH, COLORS.neutralBg, COLORS.jadeBorder, 0.7);
  scopeLines.forEach((line, idx) => {
    pushText(line, MARGIN_X + 10, y - 14 - idx * 11, {
      font: 'F1',
      size: 7.8,
      color: COLORS.muted,
    });
  });

  if (ops.length > 0) {
    pages.push(ops.join('\n'));
  }

  // Assemble PDF 1.4 objects cleanly with exact 7-bit ASCII xref byte offsets
  const objects = [];
  const kidsRefs = pages.map((_, idx) => `${5 + idx * 2} 0 R`).join(' ');
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [ ${kidsRefs} ] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[4] =
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

  pages.forEach((streamContent, idx) => {
    const pageObjId = 5 + idx * 2;
    const streamObjId = 6 + idx * 2;
    objects[pageObjId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamObjId} 0 R >>`;
    objects[streamObjId] =
      `<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream`;
  });

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = pdf.length;
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += '0000000000 65535 f \n';
  for (let id = 1; id < objects.length; id += 1) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return pdf;
}

export function downloadSummaryPdf(
  session,
  template,
  filename = 'Ringkasan-Affacadera.pdf',
) {
  const pdfString = buildSummaryPdfString(session, template);
  const bytes = new Uint8Array(pdfString.length);
  for (let i = 0; i < pdfString.length; i += 1) {
    bytes[i] = pdfString.charCodeAt(i) & 0xff;
  }
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 2000);
}
