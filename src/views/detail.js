import { clear, el } from './dom.js';
import { formatDateTime, formatTime, parseTime } from '../format.js';
import { rateFor, rateInputKind, rateTextFor, secondsFromRateText } from '../maths.js';
import { bestAndWorst, entriesForSegment, MODE_LABELS } from '../select.js';
import { validateEntry } from '../state.js';
import { createKeypad } from './keypad.js';

export function renderDetail({ body, segment, row, state, onSave, onDelete, toast }) {
  clear(body);
  const hasRate = Boolean(segment.rateUnit);
  const draft = { active: 'time', time: '', rate: '' };

  const heroInUse = el('b', { text: row.seconds === null ? '—' : formatTime(row.seconds) });
  const heroRate = el('b', { text: row.rate ? row.rate.text : '—' });

  body.appendChild(
    el('div', { class: 'detail-hero' }, [
      el('div', { class: 'hero-cell' }, [
        el('span', { text: 'Standard' }),
        el('b', { text: segment.standard }),
      ]),
      el('div', { class: 'hero-cell' }, [
        el('span', { text: 'In use' }),
        heroInUse,
      ]),
      el('div', { class: 'hero-cell' }, [
        el('span', { text: 'Rate' }),
        heroRate,
      ]),
    ])
  );

  const entries = entriesForSegment(state, segment.id)
    .slice()
    .sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
  body.appendChild(
    el('p', {
      class: 'quiet',
      text:
        'Using ' +
        MODE_LABELS[row.mode] +
        (entries.length ? ' of ' + entries.length + ' entr' + (entries.length === 1 ? 'y' : 'ies') : ' · no entries yet'),
    })
  );

  const timeValue = el('b');
  const rateValue = el('b');
  const timeField = el(
    'button',
    { class: 'field', type: 'button', 'data-active': 'true', 'aria-label': 'Time entry' },
    [el('span', { text: 'Time' }), timeValue]
  );
  const rateField = el(
    'button',
    { class: 'field', type: 'button', 'aria-label': 'Rate entry' },
    [el('span', { class: 'unit', text: segment.rateUnit || 'Rate' }), rateValue]
  );

  const fields = el('div', { class: 'field-row' }, hasRate ? [timeField, rateField] : [timeField]);
  const padRoot = el('div', { class: 'keypad' });
  const preview = el('p', { class: 'quiet', id: 'entry-preview', text: 'Enter a time or a rate.' });
  const commentInput = el('input', {
    class: 'comment',
    type: 'text',
    maxlength: '200',
    placeholder: 'Comment (optional)',
    'aria-label': 'Comment',
  });
  const saveButton = el('button', { class: 'control primary block', type: 'button' }, ['Save entry']);

  body.appendChild(
    el('div', { class: 'entry-card' }, [fields, padRoot, preview, commentInput, saveButton])
  );

  function currentSeconds() {
    if (draft.active === 'time') {
      if (!draft.time) return null;
      const parsed = parseTime(draft.time);
      return parsed === null || parsed < 1 ? null : parsed;
    }
    if (!draft.rate) return null;
    return secondsFromRateText(segment, draft.rate);
  }

  function sync() {
    if (hasRate && draft.active === 'time') {
      const seconds = draft.time ? parseTime(draft.time) : null;
      draft.rate = seconds ? rateTextFor(segment, seconds) : '';
      return;
    }
    if (draft.active === 'rate') {
      const seconds = draft.rate ? secondsFromRateText(segment, draft.rate) : null;
      draft.time = seconds ? formatTime(seconds) : '';
    }
  }

  function paint() {
    const placeholderTime = row.seconds === null ? '0:00' : formatTime(row.seconds);
    timeValue.textContent = draft.time || placeholderTime;
    timeValue.classList.toggle('placeholder', !draft.time);

    if (hasRate) {
      const reference = row.seconds === null ? '' : rateTextFor(segment, row.seconds);
      rateValue.textContent = draft.rate || reference || '—';
      rateValue.classList.toggle('placeholder', !draft.rate);
      rateField.dataset.active = draft.active === 'rate' ? 'true' : 'false';
    }
    timeField.dataset.active = draft.active === 'time' ? 'true' : 'false';

    const seconds = currentSeconds();
    if (seconds === null) {
      preview.textContent = 'Enter a time or a rate.';
      heroRate.textContent = row.rate ? row.rate.text : '—';
    } else {
      const rate = rateFor(segment, seconds);
      preview.textContent = 'Saves as ' + formatTime(seconds) + (rate ? ' · ' + rate.text : '');
      heroRate.textContent = rate ? rate.text : '—';
      heroInUse.textContent = formatTime(seconds);
    }
  }

  function onKey(key) {
    let buffer = draft[draft.active];
    if (key === '⌫') {
      buffer = buffer.slice(0, -1);
    } else if (key === ':') {
      if (draft.active !== 'time' && rateInputKind(segment) !== 'clock') return;
      if ((buffer.match(/:/g) || []).length >= 2) return;
      buffer += ':';
    } else if (key === '.') {
      if (draft.active === 'time' || buffer.includes('.')) return;
      buffer += '.';
    } else {
      buffer += key;
    }
    if (buffer.length > 8) return;
    draft[draft.active] = buffer;
    sync();
    paint();
  }

  function rebuildPad() {
    const layout =
      draft.active === 'time' || rateInputKind(segment) === 'clock' ? 'time' : 'decimal';
    createKeypad(padRoot, layout, onKey);
  }

  function switchTo(field) {
    if (!hasRate) return;
    draft.active = field;
    paint();
    rebuildPad();
  }

  timeField.addEventListener('click', () => switchTo('time'));
  rateField.addEventListener('click', () => switchTo('rate'));

  saveButton.addEventListener('click', () => {
    const seconds = currentSeconds();
    if (seconds === null) {
      toast('Enter a valid time or rate.');
      return;
    }
    const check = validateEntry({ segmentId: segment.id, seconds, comment: commentInput.value });
    if (!check.ok) {
      toast(check.error);
      return;
    }
    onSave({ segmentId: segment.id, seconds, comment: commentInput.value.trim() });
  });

  rebuildPad();
  paint();

  const historyHeader = el('h3', {}, [
    'History ',
    el('span', { class: 'quiet', text: entries.length ? '(' + entries.length + ')' : '' }),
  ]);
  const history = el('div', { class: 'history' }, [historyHeader]);

  if (!entries.length) {
    history.appendChild(
      el('p', { class: 'empty-note', text: 'No entries yet — add your first time.' })
    );
  } else {
    const { best, worst } = bestAndWorst(entries);
    history.appendChild(
      el('p', {
        class: 'quiet',
        text:
          'Best ' +
          formatTime(best.seconds) +
          (worst && worst.id !== best.id ? ' · Worst ' + formatTime(worst.seconds) : ''),
      })
    );
    const list = el('ul', { class: 'history-list' });
    for (const entry of entries) {
      const rate = rateFor(segment, entry.seconds);
      const inUse = row.entryId === entry.id;
      const deleteButton = el(
        'button',
        { class: 'history-delete', type: 'button', 'aria-label': 'Delete entry ' + formatTime(entry.seconds) },
        ['✕']
      );
      deleteButton.addEventListener('click', () => onDelete(entry));

      const item = el('li', { class: 'history-item' }, [
        el('div', {}, [
          el('div', { class: 'history-time' }, [
            formatTime(entry.seconds),
            inUse ? el('span', { class: 'badge', text: 'in use' }) : null,
          ]),
          el('div', {
            class: 'history-meta',
            text: formatDateTime(entry.savedAt) + (rate ? ' · ' + rate.text : ''),
          }),
        ]),
        deleteButton,
      ]);
      if (entry.comment) item.appendChild(el('div', { class: 'history-comment', text: entry.comment }));
      list.appendChild(item);
    }
    history.appendChild(list);
  }

  body.appendChild(history);
}
