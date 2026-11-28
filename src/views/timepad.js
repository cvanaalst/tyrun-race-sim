import { formatTime, parseTime } from '../format.js';
import { createKeypad } from './keypad.js';

let ui = null;
let buffer = '';
let current = 0;
let resolver = null;

function nodes() {
  if (ui) return ui;
  ui = {
    root: document.getElementById('timepad'),
    title: document.getElementById('timepad-title'),
    hint: document.getElementById('timepad-hint'),
    value: document.getElementById('timepad-value'),
    keys: document.getElementById('timepad-keys'),
    cancel: document.getElementById('timepad-cancel'),
    save: document.getElementById('timepad-save'),
  };

  ui.cancel.addEventListener('click', () => finish(null));
  ui.save.addEventListener('click', () => {
    const seconds = buffer ? parseTime(buffer) : current;
    if (seconds === null || seconds < 1) {
      ui.value.classList.remove('nudge');
      void ui.value.offsetWidth;
      ui.value.classList.add('nudge');
      return;
    }
    finish(seconds);
  });
  ui.root.addEventListener('click', (event) => {
    if (event.target === ui.root) finish(null);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && resolver) finish(null);
  });
  return ui;
}

function paint() {
  nodes();
  ui.value.textContent = buffer || formatTime(current);
  ui.value.classList.toggle('placeholder', !buffer);
}

function onKey(key) {
  if (key === '⌫') {
    buffer = buffer.slice(0, -1);
  } else if (key === ':') {
    if ((buffer.match(/:/g) || []).length >= 2) return;
    buffer += ':';
  } else {
    buffer += key;
  }
  if (buffer.length > 8) return;
  paint();
}

function finish(seconds) {
  nodes();
  ui.root.hidden = true;
  const done = resolver;
  resolver = null;
  if (done) done(seconds);
}

export function isTimePadOpen() {
  const root = document.getElementById('timepad');
  return Boolean(root) && !root.hidden;
}

export function askForTime(options) {
  nodes();
  current = Math.max(0, Math.round(Number(options.seconds) || 0));
  buffer = '';
  ui.title.textContent = options.title || 'Time';
  ui.hint.textContent = options.hint || 'Enter m:ss or h:mm:ss';
  createKeypad(ui.keys, 'time', onKey);
  paint();
  ui.root.hidden = false;
  return new Promise((resolve) => {
    resolver = resolve;
  });
}
