import { addEntry, createSet, deleteEntry, deleteSet, emptyState } from './state.js';
import { loadState, saveState } from './persist.js';
import { resolve } from './select.js';
import { countdownLabel, formatDate, formatDateTime, formatTime } from './format.js';
import { renderList } from './views/list.js';
import { renderTotals } from './views/totals.js';
import { renderDetail } from './views/detail.js';
import { renderSettings } from './views/settings.js';
import { renderSetDetail } from './views/setdetail.js';
import { isTimePadOpen } from './views/timepad.js';
import { askForSetComment, isSaveSetOpen } from './views/saveset.js';
import { isLoadSetOpen } from './views/loadset.js';
import { printSet } from './views/print.js';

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
  setview: document.getElementById('setview'),
  setviewBody: document.getElementById('setview-body'),
  setviewTitle: document.getElementById('setview-title'),
  setviewBack: document.getElementById('setview-back'),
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
let openSetId = null;
let settingsOpen = false;
let toastTimer = null;
let confirmResolver = null;
let meta = { version: 'dev', build: 'dev', built: 'unknown' };

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function metaContent(name, fallback) {
  const tag = document.querySelector('meta[name="' + name + '"]');
  return tag && tag.getAttribute('content') ? tag.getAttribute('content') : fallback;
}

function applyTheme(mode) {
  const resolved = mode === 'light' || mode === 'dark' ? mode : darkQuery.matches ? 'dark' : 'light';
  const root = document.documentElement;
  root.setAttribute('data-theme', resolved);
  root.setAttribute('data-theme-mode', mode);
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.setAttribute('content', resolved === 'dark' ? '#0b0d12' : '#eef2f8');
  try {
    localStorage.setItem('tyrun.theme', mode);
  } catch (error) {
    void error;
  }
}

darkQuery.addEventListener('change', () => {
  if (state.settings.theme === 'system') applyTheme('system');
});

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
  applyTheme(state.settings.theme);
  dom.countdown.textContent = countdownLabel(state.settings.raceDate);
  renderList(dom.list, resolved, state.settings, openDetail);
  renderTotals(dom.totals, resolved, state.settings, openSaveSet);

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
      meta,
      onChange: commit,
      toast: showToast,
      confirm: askConfirm,
      onOpenSet: openSetDetail,
    });
  }

  if (openSetId) {
    const set = (state.sets || []).find((candidate) => candidate.id === openSetId);
    if (set) {
      dom.setviewTitle.textContent = formatDateTime(set.savedAt);
      renderSetDetail({
        body: dom.setviewBody,
        set,
        onPrint: handlePrintSet,
        onDelete: handleDeleteSet,
      });
    } else {
      closeSetDetail();
    }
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

function openSaveSet() {
  const resolved = resolve(state);
  if (!resolved.complete) {
    showToast('Fill all 20 segments before saving a set.');
    return;
  }

  askForSetComment({
    hint: 'Total ' + formatTime(resolved.total) + ' · all 20 steps · ' + formatDate(new Date()),
  }).then((comment) => {
    if (comment === null) return;
    try {
      commit(createSet(state, comment), 'Set saved');
    } catch (error) {
      showToast(error.message);
    }
  });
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

function openSetDetail(setId) {
  openSetId = setId;
  dom.setview.hidden = false;
  dom.setviewBody.scrollTop = 0;
  render();
}

function closeSetDetail() {
  openSetId = null;
  dom.setview.hidden = true;
}

async function handlePrintSet(set) {
  const outcome = await printSet(set);
  if (outcome === 'shared') showToast('Set shared as PDF');
  else if (outcome === 'printed') showToast('Print dialog opened');
  else if (outcome === 'unsupported') showToast('Open this app in Safari, then Share → Print');
}

async function handleDeleteSet(set) {
  const ok = await askConfirm({
    title: 'Delete this set?',
    body: formatDateTime(set.savedAt) + ' · ' + formatTime(set.total) + ' will be removed.',
    confirmLabel: 'Delete',
  });
  if (!ok) return;
  closeSetDetail();
  commit(deleteSet(state, set.id), 'Set deleted');
}

function stampBuildInfo() {
  meta = {
    version: metaContent('app-version', 'dev'),
    build: metaContent('app-build', 'dev'),
    built: metaContent('app-build-date', 'unknown'),
  };
  dom.buildInfo.textContent = 'Data stays on this device · exported JSON is your only backup';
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
  dom.setviewBack.addEventListener('click', closeSetDetail);

  dom.confirmOk.addEventListener('click', () => closeConfirm(true));
  dom.confirmCancel.addEventListener('click', () => closeConfirm(false));
  dom.confirm.addEventListener('click', (event) => {
    if (event.target === dom.confirm) closeConfirm(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (isTimePadOpen() || isSaveSetOpen() || isLoadSetOpen()) return;
    if (!dom.confirm.hidden) {
      closeConfirm(false);
      return;
    }
    if (openSetId) {
      closeSetDetail();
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
  stampBuildInfo();
  wire();
  render();
  registerServiceWorker();
}

boot();
