import { clear, el } from './dom.js';
import { formatDelta, formatTime } from '../format.js';
import { KIND_LABELS, KINDS } from '../segments.js';
import { MODE_SHORT } from '../select.js';

export function renderTotals(root, resolved, settings, onSaveSet) {
  clear(root);

  const delta = el('span', { class: 'delta', id: 'total-delta' });
  if (resolved.complete) {
    const difference = resolved.total - settings.targetSeconds;
    delta.textContent = formatDelta(difference);
    delta.title = 'Target ' + formatTime(settings.targetSeconds);
    if (difference < 0) delta.className = 'delta faster';
    else if (difference > 0) delta.className = 'delta slower';
  } else {
    delta.textContent = '—';
    delta.title = 'Fill all 20 segments to compare with the target';
  }

  const saveButton = el(
    'button',
    {
      class: 'save-set' + (resolved.complete ? '' : ' is-locked'),
      type: 'button',
      id: 'save-set',
      'aria-disabled': resolved.complete ? 'false' : 'true',
      'aria-label': 'Save this set',
    },
    ['Save set']
  );
  saveButton.addEventListener('click', () => {
    if (typeof onSaveSet === 'function') onSaveSet();
  });

  root.appendChild(
    el('div', { class: 'total-main' }, [
      el('span', { class: 'total-label', text: 'Total' }),
      el('strong', { class: 'total-time', id: 'total-time', text: formatTime(resolved.total) }),
      delta,
      saveButton,
    ])
  );

  const subs = el('div', { class: 'total-sub' });
  for (const kind of KINDS) {
    subs.appendChild(
      el('div', { class: 'sub' }, [
        el('span', { text: KIND_LABELS[kind] }),
        el('b', { text: formatTime(resolved.byKind[kind]) }),
      ])
    );
  }
  root.appendChild(subs);

  const using = MODE_SHORT[settings.selectionMode] || settings.selectionMode;
  const left = el('span', {
    text:
      'using: ' +
      using +
      (resolved.overrideCount ? ' · ' + resolved.overrideCount + ' override' + (resolved.overrideCount === 1 ? '' : 's') : '') +
      ' · target ' +
      formatTime(settings.targetSeconds),
  });
  const right = el('span', {
    id: 'total-filled',
    text: resolved.complete ? 'all 20 filled' : resolved.filled + ' of 20 filled',
  });
  root.appendChild(el('div', { class: 'total-meta' }, [left, right]));
}
