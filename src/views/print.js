import { clear, el } from './dom.js';
import { formatDateTime, formatDelta, formatTime } from '../format.js';
import { getSegment, KIND_LABELS } from '../segments.js';
import { MODE_LABELS } from '../select.js';
import { buildSetPdf } from '../pdf.js';

function metaContent(name, fallback) {
  const tag = document.querySelector('meta[name="' + name + '"]');
  return tag && tag.getAttribute('content') ? tag.getAttribute('content') : fallback;
}

export function appMeta() {
  return {
    version: metaContent('app-version', 'dev'),
    build: metaContent('app-build', 'dev'),
    built: metaContent('app-build-date', 'unknown'),
  };
}

function stat(label, value) {
  return el('span', {}, [el('span', { text: label + ' ' }), el('b', { text: value })]);
}

function cell(text, className) {
  return el('td', { class: className || '' }, [String(text)]);
}

export function renderPrintSheet(set) {
  const sheet = document.getElementById('print-sheet');
  clear(sheet);
  const info = appMeta();
  const delta = set.total - set.targetSeconds;

  sheet.appendChild(
    el('header', { class: 'print-head' }, [
      el('div', {}, [
        el('h1', { text: 'TYRUN RACE SIM' }),
        set.athlete ? el('p', { class: 'print-athlete', text: set.athlete }) : null,
        set.profile ? el('p', { class: 'print-profile', text: set.profile }) : null,
        el('p', { class: 'print-set', text: '20-segment set · ' + formatDateTime(set.savedAt) }),
      ]),
      el('div', {}, [
        el('p', { text: 'Designed by CvA · Nov 2026' }),
        el('p', { text: 'Version ' + info.version + ' · build ' + info.build }),
      ]),
    ])
  );

  const summary = el('section', { class: 'print-summary' }, [
    el('h2', { text: 'Simulated total ' + formatTime(set.total) }),
  ]);
  if (set.comment) summary.appendChild(el('p', { class: 'print-comment', text: set.comment }));
  summary.appendChild(
    el('div', { class: 'print-totals' }, [
      stat(KIND_LABELS.run, formatTime(set.byKind.run)),
      stat(KIND_LABELS.workout, formatTime(set.byKind.workout)),
      stat(KIND_LABELS.transition, formatTime(set.byKind.transition)),
      stat('Target', formatTime(set.targetSeconds)),
      stat('Delta', formatDelta(delta)),
      stat('Mode', MODE_LABELS[set.mode] || set.mode),
    ])
  );
  sheet.appendChild(summary);

  const table = el('table', { class: 'print-table' }, [
    el('thead', {}, [
      el('tr', {}, [
        el('th', { text: '#' }),
        el('th', { text: 'Segment' }),
        el('th', { text: 'Standard' }),
        el('th', { class: 'num', text: 'Time' }),
        el('th', { class: 'num', text: 'Rate' }),
        el('th', { text: 'Comment' }),
      ]),
    ]),
  ]);

  const rows = set.segments
    .slice()
    .sort((a, b) => getSegment(a.segmentId).order - getSegment(b.segmentId).order);
  const tbody = el('tbody');
  for (const row of rows) {
    const segment = getSegment(row.segmentId);
    tbody.appendChild(
      el('tr', {}, [
        cell(segment.order, 'num'),
        cell(segment.name),
        cell(segment.standard),
        cell(formatTime(row.seconds), 'num'),
        cell(row.rateText || '—', 'num'),
        cell(row.comment || ''),
      ])
    );
  }
  table.appendChild(tbody);
  sheet.appendChild(table);

  sheet.appendChild(
    el('footer', { class: 'print-foot' }, [
      el('span', { text: 'TYRUN Hasselt · 7 Feb 2027' }),
      el('span', { text: info.version + ' · build ' + info.build + ' · ' + info.built }),
    ])
  );

  return sheet;
}

function isIosLike() {
  if (/iPad|iPhone|iPod/.test(navigator.userAgent || '')) return true;
  if (navigator.standalone === true) return true;
  return window.matchMedia('(display-mode: standalone)').matches;
}

function fileNameFor(set) {
  const stamp = String(set.savedAt || new Date().toISOString()).slice(0, 10);
  return 'tyrun-set-' + stamp + '.pdf';
}

async function sharePdf(set, info) {
  if (typeof navigator.share !== 'function' || typeof File !== 'function') return false;

  let file;
  try {
    file = new File([buildSetPdf(set, info)], fileNameFor(set), { type: 'application/pdf' });
  } catch (error) {
    return false;
  }
  if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
    return false;
  }

  await navigator.share({
    files: [file],
    title: 'TYRUN set ' + formatDateTime(set.savedAt),
  });
  return true;
}

/**
 * iOS Safari and installed web apps ignore window.print(), so on those we hand a
 * real PDF to the share sheet (Print / Save to Files). Desktop prints the sheet.
 */
export async function printSet(set) {
  const info = appMeta();

  if (isIosLike()) {
    try {
      if (await sharePdf(set, info)) return 'shared';
    } catch (error) {
      if (error && error.name === 'AbortError') return 'cancelled';
    }
    return 'unsupported';
  }

  renderPrintSheet(set);
  window.print();
  return 'printed';
}
