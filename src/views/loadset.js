import { clear, el } from './dom.js';
import { formatDateTime, formatTime } from '../format.js';

let ui = null;
let resolver = null;

function nodes() {
  if (ui) return ui;
  ui = {
    root: document.getElementById('loadset'),
    select: document.getElementById('loadset-select'),
    hint: document.getElementById('loadset-hint'),
    cancel: document.getElementById('loadset-cancel'),
    go: document.getElementById('loadset-go'),
  };

  ui.cancel.addEventListener('click', () => finish(null));
  ui.go.addEventListener('click', () => finish(ui.select.value || null));
  ui.root.addEventListener('click', (event) => {
    if (event.target === ui.root) finish(null);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && resolver) finish(null);
  });
  return ui;
}

function finish(setId) {
  nodes();
  ui.root.hidden = true;
  const done = resolver;
  resolver = null;
  if (done) done(setId);
}

export function isLoadSetOpen() {
  const root = document.getElementById('loadset');
  return Boolean(root) && !root.hidden;
}

export function askWhichSet(sets) {
  nodes();
  clear(ui.select);
  for (const set of sets) {
    const label =
      formatDateTime(set.savedAt) +
      ' · ' +
      formatTime(set.total) +
      (set.comment ? ' · ' + set.comment : '');
    ui.select.appendChild(el('option', { value: set.id }, [label]));
  }
  ui.hint.textContent = "Adds the set's 20 times as new entries, so the simulation uses them.";
  ui.root.hidden = false;
  return new Promise((resolve) => {
    resolver = resolve;
  });
}
