import { addEntry, deleteEntry, emptyState } from './state.js';
import { loadState, saveState } from './persist.js';
import { resolve } from './select.js';
import { countdownLabel, formatDateTime, formatTime } from './format.js';
import { renderList } from './views/list.js';
import { renderTotals } from './views/totals.js';
import { renderDetail } from './views/detail.js';
import { renderSettings } from './views/settings.js';

const dom = {
  countdown: document.getElementById('countdown'),
  list: document.getElementById('list'),
  totals: document.getElementById('totals'),
  detail: document.getElementById('detail'),
  detailBody: document.getElementById('detail-body'),
  detailName: document.getElementById('detail-name'),
  detailKind: document.getElementById('detail-kind'),
  detailBack: document.getElementById('detail-back'),
  settings: document.getElementById('settings'),
  settingsBody: document.getElementById('settings-body'),
  settingsOpen: document.getElementById('btn-settings'),
  settingsClose: document.getElementById('settings-close'),
  toast: document.getElementById('toast'),
  confirm: document.getElementById('confirm'),
  confirmTitle: document.getElementById('confirm-title'),
  confirmBody: document.getElementById('confirm-body'),
  confirmOk: document.getElementById('confirm-ok'),
  confirmCancel: document.getElementById('confirm-cancel'),
  buildInfo: document.getElementById('build-info'),
};

let state = emptyState();
let openSegmentId = null;
let settingsOpen = false;
let toastTimer = null;
let confirmResolver = null;

function showToast(message) {
  if (!message) return;
  dom.toast.textContent = message;
  dom.toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.toast.classList.remove('show');
    toastTimer = null;
  }, 2400);
}

function askConfirm({ title, body, confirmLabel }) {
  dom.confirmTitle.textContent = title || 'Confirm';
  dom.confirmBody.textContent = body || '';
  dom.confirmOk.textContent = confirmLabel || 'Confirm';
  dom.confirm.hidden = false;
  dom.confirmOk.focus();
  return new Promise((resolvePromise) => {
    confirmResolver = resolvePromise;
  });
}

function closeConfirm(result) {
  dom.confirm.hidden = true;
  const resolver = confirmResolver;
  confirmResolver = null;
  if (resolver) resolver(result);
}

function commit(nextState, message) {
  state = nextState;
  saveState(state).catch(() => {
    showToast('Could not save to this device.');
  });
  render();
  if (message) showToast(message);
}

function render() {
  const resolved = resolve(state);
  dom.countdown.textContent = countdownLabel(state.settings.raceDate);
  renderList(dom.list, resolved, state.settings, openDetail);
  renderTotals(dom.totals, resolved, state.settings);

  if (openSegmentId) {
    const row = resolved.perSegment.find((candidate) => candidate.segment.id === openSegmentId);
    if (row) {
      dom.detailName.textContent = row.segment.name;
      dom.detailKind.textContent = row.segment.kind;
      renderDetail({
        body: dom.detailBody,
        segment: row.segment,
        row,
        state,
        onSave: handleSave,
        onDelete: handleDelete,
        toast: showToast,
      });
    } else {
      closeDetail();
    }
  }

  if (settingsOpen) {
    renderSettings({
      body: dom.settingsBody,
      state,
      onChange: commit,
      toast: showToast,
      confirm: askConfirm,
    });
  }
}

function openDetail(segmentId) {
  openSegmentId = segmentId;
  dom.detail.hidden = false;
  dom.detailBody.scrollTop = 0;
  render();
}

function closeDetail() {
  openSegmentId = null;
  dom.detail.hidden = true;
}

function handleSave(input) {
  try {
    const next = addEntry(state, input);
    commit(next, 'Saved ' + formatTime(input.seconds));
  } catch (error) {
    showToast(error.message);
  }
}

async function handleDelete(entry) {
  const ok = await askConfirm({
    title: 'Delete this entry?',
    body:
      formatTime(entry.seconds) + ' saved ' + formatDateTime(entry.savedAt) + ' will be removed.',
    confirmLabel: 'Delete',
  });
  if (!ok) return;
  commit(deleteEntry(state, entry.id), 'Entry deleted');
}

function openSettings() {
  settingsOpen = true;
  dom.settings.hidden = false;
  dom.settingsBody.scrollTop = 0;
  render();
}

function closeSettings() {
  settingsOpen = false;
  dom.settings.hidden = true;
}

function stampBuildInfo() {
  const versionMeta = document.querySelector('meta[name="app-version"]');
  const dateMeta = document.querySelector('meta[name="app-build-date"]');
  const version = versionMeta ? versionMeta.getAttribute('content') : 'dev';
  const built = dateMeta ? dateMeta.getAttribute('content') : 'unknown';
  dom.buildInfo.textContent =
    'TYRUN Race Sim ' + version + ' · built ' + built + ' · data stays on this device';
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  const start = () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => {
        if (navigator.serviceWorker.controller) return;
        let announced = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (announced) return;
          announced = true;
          setTimeout(() => showToast('Offline ready'), 900);
        });
      })
      .catch(() => {
        void 0;
      });
  };

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}

function wire() {
  dom.settingsOpen.addEventListener('click', openSettings);
  dom.settingsClose.addEventListener('click', closeSettings);
  dom.detailBack.addEventListener('click', closeDetail);

  dom.confirmOk.addEventListener('click', () => closeConfirm(true));
  dom.confirmCancel.addEventListener('click', () => closeConfirm(false));
  dom.confirm.addEventListener('click', (event) => {
    if (event.target === dom.confirm) closeConfirm(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!dom.confirm.hidden) {
      closeConfirm(false);
      return;
    }
    if (settingsOpen) {
      closeSettings();
      return;
    }
    if (openSegmentId) closeDetail();
  });
}

async function boot() {
  try {
    state = await loadState();
  } catch (error) {
    void error;
    state = emptyState();
  }
  saveState(state);
  wire();
  render();
  stampBuildInfo();
  registerServiceWorker();
}

boot();
