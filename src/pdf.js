import { formatDateTime, formatDelta, formatTime } from './format.js';
import { getSegment, KIND_LABELS } from './segments.js';
import { MODE_LABELS } from './select.js';

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const ROW_HEIGHT = 26;

const TRANSLITERATE = {
  '·': '-',
  '—': '-',
  '–': '-',
  '’': "'",
  '‘': "'",
  '“': '"',
  '”': '"',
  '×': 'x',
  '…': '...',
  '°': 'deg',
  '≥': '>=',
  '≤': '<=',
};

export function sanitizePdfText(value, limit = 400) {
  return String(value === null || value === undefined ? '' : value)
    .slice(0, limit)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[·—–’‘“”×…°≥≤]/g, (character) => TRANSLITERATE[character] || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapePdfText(text) {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function textWidth(text, size, bold) {
  return text.length * size * (bold ? 0.6 : 0.55);
}

function fit(text, maxWidth, size, bold) {
  const clean = sanitizePdfText(text);
  if (!clean) return '';
  if (textWidth(clean, size, bold) <= maxWidth) return clean;
  let cut = clean;
  while (cut.length > 1 && textWidth(cut + '...', size, bold) > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return cut.replace(/\s+$/, '') + '...';
}

function buildContent(set, info) {
  const parts = [];
  const draw = (x, y, value, size, bold, gray) => {
    if (!value) return;
    parts.push(
      (gray || '0') +
        ' g BT /' +
        (bold ? 'F2' : 'F1') +
        ' ' +
        size +
        ' Tf 1 0 0 1 ' +
        x.toFixed(2) +
        ' ' +
        y.toFixed(2) +
        ' Tm (' +
        escapePdfText(value) +
        ') Tj ET'
    );
  };
  const drawText = (x, y, str, size, bold, gray) => {
    draw(x, y, sanitizePdfText(str), size, bold, gray);
  };
  const drawRight = (edge, y, str, size, bold, gray) => {
    const value = sanitizePdfText(str);
    draw(edge - textWidth(value, size, bold), y, value, size, bold, gray);
  };
  const rule = (x1, y1, x2, y2, width, gray) => {
    parts.push(width + ' w ' + gray + ' G ' + x1.toFixed(2) + ' ' + y1.toFixed(2) + ' m ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + ' l S');
  };

  const top = PAGE_H - 52;
  drawText(MARGIN, top, 'TYRUN RACE SIM', 15, true);
  drawRight(PAGE_W - MARGIN, top, 'Designed by CvA · Nov 2026', 8, false, '0.25');
  drawRight(PAGE_W - MARGIN, top - 11, 'Version ' + info.version + ' · build ' + info.build, 8, false, '0.25');

  let headerBottom = top;
  if (set.athlete) {
    headerBottom -= 18;
    drawText(MARGIN, headerBottom, fit(set.athlete, PAGE_W - MARGIN * 2, 11, true), 11, true);
  }
  if (set.profile) {
    headerBottom -= 13;
    drawText(MARGIN, headerBottom, fit(set.profile, PAGE_W - MARGIN * 2, 9, false), 9, false, '0.3');
  }

  const ruleY = headerBottom - 10;
  rule(MARGIN, ruleY, PAGE_W - MARGIN, ruleY, 0.9, '0.2');

  let y = ruleY - 21;
  drawText(MARGIN, y, formatDateTime(set.savedAt), 12, true);

  if (set.comment) {
    y -= 15;
    drawText(MARGIN, y, fit(set.comment, PAGE_W - MARGIN * 2, 9, false), 9, false, '0.25');
  }

  y -= 19;
  drawText(
    MARGIN,
    y,
    'Total ' +
      formatTime(set.total) +
      '    ' +
      KIND_LABELS.run +
      ' ' +
      formatTime(set.byKind.run) +
      '    ' +
      KIND_LABELS.workout +
      ' ' +
      formatTime(set.byKind.workout) +
      '    ' +
      KIND_LABELS.transition +
      ' ' +
      formatTime(set.byKind.transition),
    9,
    false
  );

  y -= 13;
  drawText(
    MARGIN,
    y,
    'Target ' +
      formatTime(set.targetSeconds) +
      '    Delta ' +
      formatDelta(set.total - set.targetSeconds) +
      '    Mode ' +
      String(MODE_LABELS[set.mode] || set.mode),
    9,
    false
  );

  const tableTop = y - 26;
  const indexX = MARGIN;
  const nameX = MARGIN + 18;
  const nameMax = 240;
  const timeRight = MARGIN + 340;
  const rateRight = MARGIN + 412;
  const subX = MARGIN + 18;
  const subMax = 168;
  const commentX = MARGIN + 200;
  const commentMax = PAGE_W - MARGIN - commentX;

  drawText(indexX, tableTop, '#', 7.5, true, '0.35');
  drawText(nameX, tableTop, 'SEGMENT', 7.5, true, '0.35');
  drawRight(timeRight, tableTop, 'TIME', 7.5, true, '0.35');
  drawRight(rateRight, tableTop, 'RATE', 7.5, true, '0.35');
  rule(MARGIN, tableTop - 6, PAGE_W - MARGIN, tableTop - 6, 0.6, '0.3');

  const rows = set.segments
    .slice()
    .sort((a, b) => getSegment(a.segmentId).order - getSegment(b.segmentId).order);

  rows.forEach((row, index) => {
    const segment = getSegment(row.segmentId);
    const rowY = tableTop - 20 - index * ROW_HEIGHT;

    drawText(indexX, rowY, String(segment.order), 8, false, '0.35');
    drawText(nameX, rowY, fit(segment.name, nameMax, 8, false), 8, false);
    drawRight(timeRight, rowY, formatTime(row.seconds), 8, true);
    drawRight(rateRight, rowY, fit(row.rateText || '-', 62, 8, false), 8, false, '0.3');

    if (segment.kind !== 'transition') {
      drawText(subX, rowY - 9.5, fit(segment.standard, subMax, 7.2, false), 7.2, false, '0.35');
    }
    if (row.comment) {
      drawText(commentX, rowY - 9.5, fit(row.comment, commentMax, 7.2, false), 7.2, false, '0.4');
    }
    rule(MARGIN, rowY - 16.5, PAGE_W - MARGIN, rowY - 16.5, 0.3, '0.82');
  });

  const footY = 46;
  rule(MARGIN, footY + 12, PAGE_W - MARGIN, footY + 12, 0.3, '0.82');
  drawText(MARGIN, footY, 'TYRUN Hasselt · 7 Feb 2027', 7.5, false, '0.35');
  drawRight(
    PAGE_W - MARGIN,
    footY,
    info.version + ' · build ' + info.build + (info.built ? ' · ' + info.built : ''),
    7.5,
    false,
    '0.35'
  );

  return parts.join('\n') + '\n';
}

export function buildSetPdf(set, info = {}) {
  const meta = {
    version: info.version || '1.02',
    build: info.build || '1',
    built: info.built || '',
  };
  const content = buildContent(set, meta);

  const objects = [
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
      PAGE_W +
      ' ' +
      PAGE_H +
      '] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>',
    '<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let index = 1; index < objects.length; index += 1) {
    offsets[index] = pdf.length;
    pdf += index + ' 0 obj\n' + objects[index] + '\nendobj\n';
  }

  const xrefOffset = pdf.length;
  pdf += 'xref\n0 ' + objects.length + '\n0000000000 65535 f \n';
  for (let index = 1; index < objects.length; index += 1) {
    pdf += String(offsets[index]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += 'trailer\n<< /Size ' + objects.length + ' /Root 1 0 R >>\nstartxref\n' + xrefOffset + '\n%%EOF\n';

  return new TextEncoder().encode(pdf);
}
