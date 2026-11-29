import { clear, el } from './dom.js';
import { countdownLabel, formatDateTime, formatDelta, formatTime } from '../format.js';
import { GLOBAL_MODES, MODE_LABELS } from '../select.js';
import { LEADERBOARD_URL, SEGMENTS } from '../segments.js';
import {
  AGE_GROUPS,
  CATEGORIES,
  deleteSet,
  DIVISIONS,
  emptyState,
  loadSet,
  profileLabel,
  setOverride,
  setSetting,
  stateFromText,
  stateSummary,
  stateToText,
  THEMES,
} from '../state.js';
import { askForTime } from './timepad.js';
import { askWhichSet } from './loadset.js';
import { printSet } from './print.js';

const THEME_LABELS = { system: 'System', light: 'Light', dark: 'Dark' };
const THEME_HINTS = {
  system: 'Follow the iPhone appearance',
  light: 'Always light',
  dark: 'Always dark',
};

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

function aboutRow(label, value) {
  return el('div', { class: 'about-row' }, [el('span', { text: label }), el('b', { text: value })]);
}

export function renderSettings({ body, state, meta, onChange, toast, confirm, onOpenSet }) {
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
        (summary.overrides ? ' · ' + summary.overrides + ' override' + (summary.overrides === 1 ? '' : 's') : '') +
        (summary.sets ? ' · ' + summary.sets + ' saved set' + (summary.sets === 1 ? '' : 's') : ''),
    })
  );

  const targetButton = el(
    'button',
    {
      class: 'setting-value',
      type: 'button',
      id: 'set-target',
      'aria-label': 'Target total time, ' + formatTime(state.settings.targetSeconds),
    },
    [formatTime(state.settings.targetSeconds)]
  );
  targetButton.addEventListener('click', async () => {
    const seconds = await askForTime({
      title: 'Target total',
      hint: 'Enter m:ss or h:mm:ss',
      seconds: state.settings.targetSeconds,
    });
    if (seconds === null) return;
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

  const leaderboardLink = el(
    'a',
    {
      class: 'control link-button',
      href: LEADERBOARD_URL,
      target: '_blank',
      rel: 'noopener noreferrer',
      'aria-label': 'Open the official TYRUN leaderboard',
    },
    ['Open leaderboard ↗']
  );

  body.appendChild(
    el('section', { class: 'settings-group' }, [
      el('h3', { text: 'Race' }),
      el('div', { class: 'setting-row' }, [el('span', { text: 'Target total' }), targetButton]),
      el('div', { class: 'setting-row' }, [el('span', { text: 'Best times' }), leaderboardLink]),
      el('label', { class: 'setting-row' }, [el('span', { text: 'Race date' }), dateInput]),
      el('p', {
        class: 'quiet',
        text:
          countdownLabel(state.settings.raceDate) +
          ' to go · delta shows once all 20 segments have a time',
      }),
      el('p', {
        class: 'quiet',
        text: 'On the leaderboard, filter your division, category and age group, then copy the winning time into Target total.',
      }),
    ])
  );

  function selectRow(label, options, value, key) {
    const select = el('select', { 'aria-label': label });
    for (const option of options) {
      const id = typeof option === 'string' ? option : option.id;
      const text = typeof option === 'string' ? option : option.label;
      select.appendChild(el('option', { value: id }, [text]));
    }
    select.value = value;
    select.addEventListener('change', () => {
      try {
        onChange(setSetting(state, key, select.value), label + ' updated');
      } catch (error) {
        toast(error.message);
        select.value = state.settings[key];
      }
    });
    return el('div', { class: 'setting-row' }, [el('span', { text: label }), select]);
  }

  const nameInput = el('input', {
    id: 'set-athlete',
    type: 'text',
    class: 'name-input',
    maxlength: '60',
    value: state.settings.athleteName,
    placeholder: 'Your name',
    'aria-label': 'Athlete name',
  });
  nameInput.addEventListener('change', () => {
    try {
      onChange(setSetting(state, 'athleteName', nameInput.value), 'Name updated');
    } catch (error) {
      toast(error.message);
      nameInput.value = state.settings.athleteName;
    }
  });

  body.appendChild(
    el('section', { class: 'settings-group' }, [
      el('h3', { text: 'My category' }),
      el('label', { class: 'setting-row' }, [el('span', { text: 'Athlete' }), nameInput]),
      selectRow('Division', DIVISIONS, state.settings.division, 'division'),
      selectRow('Category', CATEGORIES, state.settings.category, 'category'),
      selectRow('Age group', AGE_GROUPS, state.settings.ageGroup, 'ageGroup'),
      el('p', {
        class: 'quiet',
        text:
          (state.settings.athleteName ? state.settings.athleteName + ' · ' : '') +
          profileLabel(state.settings),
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
      if (input.checked) {
        onChange(
          setSetting(state, 'selectionMode', mode),
          'Using ' + MODE_LABELS[mode].toLowerCase()
        );
      }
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

  const themeList = el('div', { class: 'mode-list' });
  for (const theme of THEMES) {
    const input = el('input', {
      type: 'radio',
      name: 'theme',
      value: theme,
      checked: state.settings.theme === theme,
    });
    input.addEventListener('change', () => {
      if (input.checked) onChange(setSetting(state, 'theme', theme), 'Theme: ' + THEME_LABELS[theme].toLowerCase());
    });
    themeList.appendChild(
      el('label', { class: 'mode-option' }, [
        input,
        el('span', {}, [THEME_LABELS[theme], el('small', { text: THEME_HINTS[theme] })]),
      ])
    );
  }

  body.appendChild(
    el('section', { class: 'settings-group' }, [
      el('h3', { text: 'Appearance' }),
      themeList,
    ])
  );

  body.appendChild(
    el('section', { class: 'settings-group' }, [
      el('h3', { text: 'Saved sets' }),
      el('p', {
        class: 'quiet',
        text: 'Save a set with the “Save set” button on the main screen. On iPhone, Print opens the share sheet — pick Print (or Save to Files) there.',
      }),
    ])
  );

  const sets = state.sets || [];
  const setsList = el('ul', { class: 'set-list' });
  if (!sets.length) {
    body.appendChild(
      el('p', { class: 'empty-note', text: 'No sets saved yet. Fill all 20 segments, then save.' })
    );
  } else {
    for (const set of sets) {
      const viewButton = el('button', { class: 'control', type: 'button' }, ['View']);
      viewButton.addEventListener('click', () => {
        if (typeof onOpenSet === 'function') onOpenSet(set.id);
      });
      const printButton = el('button', { class: 'control', type: 'button' }, ['Print']);
      printButton.addEventListener('click', async () => {
        const outcome = await printSet(set);
        if (outcome === 'shared') toast('Set shared as PDF');
        else if (outcome === 'printed') toast('Print dialog opened');
        else if (outcome === 'unsupported') toast('Open this app in Safari, then Share → Print');
      });
      const deleteButton = el('button', { class: 'control danger', type: 'button' }, ['Delete']);
      deleteButton.addEventListener('click', async () => {
        const ok = await confirm({
          title: 'Delete this set?',
          body: formatDateTime(set.savedAt) + ' · ' + formatTime(set.total) + ' will be removed.',
          confirmLabel: 'Delete',
        });
        if (!ok) return;
        onChange(deleteSet(state, set.id), 'Set deleted');
      });

      setsList.appendChild(
        el('li', { class: 'set-item' }, [
          el('div', { class: 'set-head' }, [
            el('span', { class: 'set-title', text: formatDateTime(set.savedAt) }),
            el('span', { class: 'set-total', text: formatTime(set.total) }),
          ]),
          el('div', {
            class: 'set-comment',
            text:
              (set.comment || 'No comment') +
              ' · ' +
              formatTime(set.byKind.run) +
              ' run · ' +
              formatTime(set.byKind.workout) +
              ' work · ' +
              formatTime(set.byKind.transition) +
              ' trans · ' +
              formatDelta(set.total - set.targetSeconds) +
              ' vs target',
          }),
          el('div', { class: 'set-actions' }, [viewButton, printButton, deleteButton]),
        ])
      );
    }
    body.appendChild(setsList);
  }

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
        ' segments and ' +
        nextSummary.sets +
        ' saved sets.',
      confirmLabel: 'Import',
    });
    if (!ok) return;
    onChange(next, 'Imported ' + nextSummary.entries + ' entries');
  });

  const loadSetButton = el('button', { class: 'control', type: 'button' }, ['Load saved set']);
  loadSetButton.addEventListener('click', async () => {
    const available = state.sets || [];
    if (!available.length) {
      toast('Save a set first, then it can be loaded here.');
      return;
    }
    const setId = await askWhichSet(available);
    if (setId === null) return;
    try {
      onChange(loadSet(state, setId), 'Saved set loaded');
    } catch (error) {
      toast(error.message);
    }
  });

  const resetButton = el('button', { class: 'control danger', type: 'button' }, ['Reset all data']);
  resetButton.addEventListener('click', async () => {
    const ok = await confirm({
      title: 'Reset everything?',
      body: 'All entries, comments, overrides, saved sets and settings return to a fresh install.',
      confirmLabel: 'Reset',
    });
    if (!ok) return;
    onChange(emptyState(), 'Data reset');
  });

  body.appendChild(
    el('section', { class: 'settings-group' }, [
      el('h3', { text: 'Data' }),
      el('div', { class: 'button-row' }, [exportButton, importButton, loadSetButton, resetButton]),
      fileInput,
      el('p', {
        class: 'quiet',
        text: 'Everything lives on this device. Export is your only backup — iOS can clear website data.',
      }),
    ])
  );

  body.appendChild(
    el('section', { class: 'settings-group' }, [
      el('h3', { text: 'About' }),
      el('div', { class: 'about-list' }, [
        aboutRow('Version', meta.version),
        aboutRow('Build', meta.build),
        aboutRow('Built', meta.built),
        aboutRow('Course', '20 segments · 4 runs, 8 workouts, 8 transitions'),
      ]),
      el('p', { class: 'about-signature', text: 'Designed by CvA · Nov 2026' }),
    ])
  );
}
