import { clear, el } from './dom.js';
import { formatDateTime, formatDelta, formatTime } from '../format.js';
import { getSegment, KIND_LABELS, KINDS } from '../segments.js';
import { MODE_LABELS } from '../select.js';

export function renderSetDetail({ body, set, onPrint, onDelete }) {
  clear(body);

  body.appendChild(
    el('p', {
      class: 'quiet',
      text:
        [set.athlete, set.profile].filter(Boolean).join(' · ') ||
        'Name and category not recorded for this set',
    })
  );

  const difference = set.total - set.targetSeconds;
  const totalCard = el('div', { class: 'set-detail-total' }, [
    el('div', { class: 'set-detail-main' }, [
      el('span', { class: 'set-detail-label', text: 'Total' }),
      el('strong', { class: 'set-detail-time', text: formatTime(set.total) }),
    ]),
    el('div', { class: 'set-detail-delta' }, [
      el('span', { text: 'target ' + formatTime(set.targetSeconds) }),
      el('b', { class: difference <= 0 ? 'faster' : 'slower', text: formatDelta(difference) }),
    ]),
  ]);
  body.appendChild(totalCard);

  const subs = el('div', { class: 'total-sub' });
  for (const kind of KINDS) {
    subs.appendChild(
      el('div', { class: 'sub' }, [
        el('span', { text: KIND_LABELS[kind] }),
        el('b', { text: formatTime(set.byKind[kind]) }),
      ])
    );
  }
  body.appendChild(subs);

  body.appendChild(
    el('p', {
      class: 'quiet',
      text:
        'Mode ' +
        (MODE_LABELS[set.mode] || set.mode) +
        ' · saved ' +
        formatDateTime(set.savedAt),
    })
  );

  if (set.comment) {
    body.appendChild(el('p', { class: 'set-detail-comment', text: set.comment }));
  }

  const list = el('ul', { class: 'step-list' });
  const rows = set.segments
    .slice()
    .sort((a, b) => getSegment(a.segmentId).order - getSegment(b.segmentId).order);

  for (const row of rows) {
    const segment = getSegment(row.segmentId);
    const item = el('li', { class: 'step', 'data-kind': segment.kind }, [
      el('span', { class: 'step-index', text: String(segment.order) }),
      el('div', { class: 'step-main' }, [
        el('span', { class: 'step-name', text: segment.name }),
        segment.kind === 'transition'
          ? null
          : el('span', { class: 'step-standard', text: segment.standard }),
      ]),
      el('div', { class: 'step-values' }, [
        el('b', { text: formatTime(row.seconds) }),
        el('span', { text: row.rateText || '' }),
      ]),
    ]);
    if (row.comment) {
      item.appendChild(el('p', { class: 'step-comment', text: row.comment }));
    }
    list.appendChild(item);
  }
  body.appendChild(list);

  const printButton = el('button', { class: 'control', type: 'button' }, ['Print']);
  printButton.addEventListener('click', () => onPrint(set));

  const deleteButton = el('button', { class: 'control danger', type: 'button' }, ['Delete set']);
  deleteButton.addEventListener('click', () => onDelete(set));

  body.appendChild(el('div', { class: 'button-row set-detail-actions' }, [printButton, deleteButton]));
}
