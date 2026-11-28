import { clear, el } from './dom.js';
import { countdownLabel, formatDateTime, formatTime, parseTime } from '../format.js';
import { GLOBAL_MODES, MODE_LABELS } from '../select.js';
import { SEGMENTS } from '../segments.js';
import {
  applyReference,
  emptyState,
  parseReference,
  setOverride,
  setSetting,
  stateFromText,
  stateSummary,
  stateToText,
} from '../state.js';

const MODE_HINTS = {
  best: 'Fastest entry in each segment',
  worst: 'Slowest entry in each segment',
  average: 'Rounded mean of each segment',
  latest: 'Most recently saved entry',
};

function downloadState(state) {
  const text = stateToText(state);
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const link = el('a', { href: url, download: 'tyrun-race-sim-' + stamp + '.json' });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function overrideValue(override) {
  if (!override) return 'global';
  if (typeof override === 'string') return override;
  return override.mode === 'specific' ? 'entry:' + override.entryId : override.mode;
}

export function renderSettings({ body, state, onChange, toast, confirm }) {
  clear(body);
  const summary = stateSummary(state);

  body.appendChild(
    el('p', {
      class: 'quiet',
      text:
        summary.entries +
        ' entr' +
        (summary.entries === 1 ? 'y' : 'ies') +
        ' across ' +
        summary.segments +
        ' of 20 segments' +
        (summary.overrides ? ' · ' + summary.overrides + ' override' + (summary.overrides === 1 ? '' : 's') : ''),
    })
  );

  const targetInput = el('input', {
    id: 'set-target',
    type: 'text',
    inputmode: 'numeric',
    value: formatTime(state.settings.targetSeconds),
    'aria-label': 'Target total time',
  });
  targetInput.addEventListener('change', () => {
    const seconds = parseTime(targetInput.value);
    if (seconds === null || seconds < 1) {
      toast('Enter the target as m:ss or h:mm:ss.');
      targetInput.value = formatTime(state.settings.targetSeconds);
      return;
    }
    try {
      onChange(setSetting(state, 'targetSeconds', seconds), 'Target updated');
    } catch (error) {
      toast(error.message);
    }
  });

  const dateInput = el('input', {
    id: 'set-date',
    type: 'date',
    value: state.settings.raceDate,
    'aria-label': 'Race date',
  });
  dateInput.addEventListener('change', () => {
    try {
      onChange(setSetting(state, 'raceDate', dateInput.value), 'Race date updated');
    } catch (error) {
      toast(error.message);
      dateInput.value = state.settings.raceDate;
    }
  });

  body.appendChild(
    el('section', { class: 'settings-group' }, [
      el('h3', { text: 'Race' }),
      el('label', { class: 'setting-row' }, [el('span', { text: 'Target total' }), targetInput]),
      el('label', { class: 'setting-row' }, [el('span', { text: 'Race date' }), dateInput]),
      el('p', {
        class: 'quiet',
        text:
          countdownLabel(state.settings.raceDate) +
          ' to go' +
          ' · delta shows once all 20 segments have a time',
      }),
    ])
  );

  const ratesToggle = el('input', {
    id: 'set-rates',
    type: 'checkbox',
    checked: state.settings.showRates,
    'aria-label': 'Show rates',
  });
  ratesToggle.addEventListener('change', () => {
    onChange(setSetting(state, 'showRates', ratesToggle.checked));
  });

  const modeList = el('div', { class: 'mode-list' });
  for (const mode of GLOBAL_MODES) {
    const input = el('input', {
      type: 'radio',
      name: 'global-mode',
      value: mode,
      checked: state.settings.selectionMode === mode,
    });
    input.addEventListener('change', () => {
      if (input.checked) onChange(setSetting(state, 'selectionMode', mode), 'Using ' + MODE_LABELS[mode].toLowerCase());
    });
    modeList.appendChild(
      el('label', { class: 'mode-option' }, [
        input,
        el('span', {}, [MODE_LABELS[mode], el('small', { text: MODE_HINTS[mode] })]),
      ])
    );
  }

  body.appendChild(
    el('section', { class: 'settings-group' }, [
      el('h3', { text: 'Simulation' }),
      el('label', { class: 'setting-row' }, [el('span', { text: 'Show rates' }), ratesToggle]),
      modeList,
      el('p', { class: 'quiet', text: 'Specific entry is chosen per segment, below.' }),
    ])
  );

  const overrideList = el('div', { class: 'override-list' });
  for (const segment of SEGMENTS) {
    const select = el('select', { 'aria-label': 'Mode for ' + segment.name });
    select.appendChild(el('option', { value: 'global' }, ['Use global']));
    for (const mode of GLOBAL_MODES) {
      select.appendChild(el('option', { value: mode }, [MODE_LABELS[mode]]));
    }
    const segmentEntries = state.entries
      .filter((entry) => entry.segmentId === segment.id)
      .slice()
      .sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
    for (const entry of segmentEntries) {
      select.appendChild(
        el('option', { value: 'entry:' + entry.id }, [
          formatDateTime(entry.savedAt) + ' · ' + formatTime(entry.seconds),
        ])
      );
    }
    select.value = overrideValue(state.overrides[segment.id]);
    if (select.selectedIndex < 0) select.value = 'global';
    select.addEventListener('change', () => {
      const value = select.value;
      try {
        if (value === 'global') {
          onChange(setOverride(state, segment.id, null), 'Using global mode');
        } else if (value.indexOf('entry:') === 0) {
          onChange(
            setOverride(state, segment.id, { mode: 'specific', entryId: value.slice(6) }),
            segment.name + ' pinned to one entry'
          );
        } else {
          onChange(
            setOverride(state, segment.id, value),
            segment.name + ' uses ' + MODE_LABELS[value].toLowerCase()
          );
        }
      } catch (error) {
        toast(error.message);
      }
    });
    overrideList.appendChild(
      el('div', { class: 'override-row' }, [el('span', { text: segment.name }), select])
    );
  }

  body.appendChild(
    el('section', { class: 'settings-group' }, [
      el('h3', { text: 'Per-segment mode' }),
      overrideList,
      el('p', { class: 'quiet', text: 'Overrides beat the global mode for that segment only.' }),
    ])
  );

  const exportButton = el('button', { class: 'control', type: 'button' }, ['Export JSON']);
  exportButton.addEventListener('click', () => {
    downloadState(state);
    toast('Exported ' + summary.entries + ' entries');
  });

  const fileInput = el('input', { id: 'import-file', type: 'file', accept: 'application/json,.json', hidden: true });
  const importButton = el('button', { class: 'control', type: 'button' }, ['Import JSON']);
  importButton.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    let text;
    try {
      text = await file.text();
    } catch (error) {
      toast('Could not read that file.');
      return;
    }
    let next;
    try {
      next = stateFromText(text);
    } catch (error) {
      toast(error.message);
      return;
    }
    const nextSummary = stateSummary(next);
    const ok = await confirm({
      title: 'Replace all data?',
      body:
        'This replaces everything on this device with ' +
        nextSummary.entries +
        ' entries across ' +
        nextSummary.segments +
        ' segments.',
      confirmLabel: 'Import',
    });
    if (!ok) return;
    onChange(next, 'Imported ' + nextSummary.entries + ' entries');
  });

  const referenceButton = el('button', { class: 'control', type: 'button' }, ['Load reference run']);
  referenceButton.addEventListener('click', async () => {
    let text = '';
    try {
      const response = await fetch('./data/seed.json', { cache: 'no-cache' });
      if (!response.ok) throw new Error('missing file');
      text = await response.text();
    } catch (error) {
      if (window.__TYRUN_SEED__) {
        text = JSON.stringify(window.__TYRUN_SEED__);
      } else {
        toast('The reference file is not available here.');
        return;
      }
    }
    let entries;
    try {
      entries = parseReference(text);
    } catch (error) {
      toast(error.message);
      return;
    }
    const total = entries.reduce((sum, entry) => sum + entry.seconds, 0);
    const ok = await confirm({
      title: 'Load the reference run?',
      body:
        'Adds ' + entries.length + ' entries from TYRUN Den Bosch, bib 351.\nThe simulated total will read ' +
        formatTime(total) +
        ' (' +
        total +
        ' s) with everything on Best.',
      confirmLabel: 'Load run',
    });
    if (!ok) return;
    onChange(applyReference(state, entries), 'Reference run loaded');
  });

  const resetButton = el('button', { class: 'control danger', type: 'button' }, ['Reset all data']);
  resetButton.addEventListener('click', async () => {
    const ok = await confirm({
      title: 'Reset everything?',
      body: 'All entries, comments, overrides and settings return to a fresh install.',
      confirmLabel: 'Reset',
    });
    if (!ok) return;
    onChange(emptyState(), 'Data reset');
  });

  body.appendChild(
    el('section', { class: 'settings-group' }, [
      el('h3', { text: 'Data' }),
      el('div', { class: 'button-row' }, [exportButton, importButton, referenceButton, resetButton]),
      fileInput,
      el('p', {
        class: 'quiet',
        text: 'Everything lives on this device. Export is your only backup — iOS can clear website data.',
      }),
    ])
  );
}
