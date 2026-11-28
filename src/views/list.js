import { clear, el } from './dom.js';
import { formatTime } from '../format.js';
import { MODE_SHORT } from '../select.js';

function badgeLabel(override, row) {
  if (!override) return '';
  const mode = typeof override === 'string' ? override : override.mode;
  if (mode === 'specific') return 'pick';
  return MODE_SHORT[mode] || mode;
}

export function renderList(root, resolved, settings, onOpen) {
  clear(root);
  const fragment = document.createDocumentFragment();

  for (const row of resolved.perSegment) {
    const { segment, seconds, rate, override } = row;
    const filled = seconds !== null;

    const button = el('button', {
      class: 'row-main',
      type: 'button',
      'aria-label':
        segment.name +
        ' — ' +
        (filled ? formatTime(seconds) : 'not filled') +
        (override ? ' — override ' + badgeLabel(override, row) : ''),
    });
    button.appendChild(el('span', { class: 'row-index', text: String(segment.order) }));
    button.appendChild(el('span', { class: 'row-name', text: segment.name }));

    const meta = el('span', { class: 'row-meta' });
    if (segment.kind !== 'transition') {
      meta.appendChild(el('span', { text: segment.standard }));
    }
    if (settings.showRates && filled && rate) {
      meta.appendChild(el('span', { class: 'row-rate', text: rate.text }));
    }
    if (override) meta.appendChild(el('span', { class: 'badge', text: badgeLabel(override, row) }));
    button.appendChild(meta);

    button.appendChild(
      el('span', { class: 'row-value', text: filled ? formatTime(seconds) : '0:00' })
    );

    button.addEventListener('click', () => onOpen(segment.id));

    fragment.appendChild(
      el('li', { class: 'row' + (filled ? '' : ' empty'), 'data-kind': segment.kind }, [button])
    );
  }

  root.appendChild(fragment);
}
