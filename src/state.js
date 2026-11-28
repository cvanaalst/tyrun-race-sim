import { DEFAULT_TARGET_SECONDS, getSegment, isSegmentId, RACE_DATE } from './segments.js';
import { GLOBAL_MODES, resolve } from './select.js';
import { parseLocalDate } from './format.js';

export const STATE_VERSION = 2;
export const MAX_SECONDS = 21600;
export const MAX_TARGET_SECONDS = 86400;
export const MAX_COMMENT = 200;
export const THEMES = ['system', 'light', 'dark'];

export const DIVISIONS = [
  { id: 'pro', label: 'Pro' },
  { id: 'open', label: 'Open' },
  { id: 'scaled', label: 'Scaled' },
];

export const CATEGORIES = [
  { id: 'doubles-men', label: 'Doubles Men' },
  { id: 'doubles-mixed', label: 'Doubles Mixed' },
  { id: 'doubles-women', label: 'Doubles Women' },
  { id: 'singles-men', label: 'Singles Men' },
  { id: 'singles-women', label: 'Singles Women' },
];

export const AGE_GROUPS = ['U20', '20-29', '30-39', '40-49', '50-59', '60+'];

const DIVISION_IDS = DIVISIONS.map((division) => division.id);
const CATEGORY_IDS = CATEGORIES.map((category) => category.id);

export function profileLabel(settings) {
  const division = DIVISIONS.find((candidate) => candidate.id === settings.division);
  const category = CATEGORIES.find((candidate) => candidate.id === settings.category);
  return [division ? division.label : '', category ? category.label : '', settings.ageGroup || '']
    .filter(Boolean)
    .join(' · ');
}

export function emptyState() {
  return {
    version: STATE_VERSION,
    settings: {
      targetSeconds: DEFAULT_TARGET_SECONDS,
      raceDate: RACE_DATE,
      showRates: true,
      selectionMode: 'best',
      theme: 'system',
      division: 'open',
      category: 'singles-men',
      ageGroup: '60+',
    },
    overrides: {},
    entries: [],
    sets: [],
  };
}

export function makeId(prefix = 'e') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function validateEntry({ segmentId, seconds, comment }) {
  if (!isSegmentId(segmentId)) return { ok: false, error: 'Unknown segment.' };
  const value = Number(seconds);
  if (!Number.isInteger(value) || value < 1 || value > MAX_SECONDS) {
    return { ok: false, error: 'Enter a time between 1 second and 6 hours.' };
  }
  if (comment !== undefined && comment !== null && String(comment).length > MAX_COMMENT) {
    return { ok: false, error: 'Comment is limited to 200 characters.' };
  }
  return { ok: true };
}

export function addEntry(state, input) {
  const check = validateEntry(input);
  if (!check.ok) throw new Error(check.error);
  const savedAt =
    typeof input.savedAt === 'string' && !Number.isNaN(Date.parse(input.savedAt))
      ? input.savedAt
      : new Date().toISOString();
  const entry = {
    id: input.id || makeId(),
    segmentId: input.segmentId,
    seconds: Math.round(Number(input.seconds)),
    savedAt,
    comment: String(input.comment || '').slice(0, MAX_COMMENT),
  };
  return { ...state, entries: state.entries.concat(entry) };
}

export function deleteEntry(state, entryId) {
  const entries = state.entries.filter((entry) => entry.id !== entryId);
  const overrides = {};
  for (const [segmentId, value] of Object.entries(state.overrides || {})) {
    if (value && typeof value === 'object' && value.entryId === entryId) continue;
    overrides[segmentId] = value;
  }
  return { ...state, entries, overrides };
}

export function deleteEntriesForSegment(state, segmentId) {
  const doomed = state.entries.filter((entry) => entry.segmentId === segmentId).map((entry) => entry.id);
  return doomed.reduce((current, entryId) => deleteEntry(current, entryId), state);
}

export function setOverride(state, segmentId, override) {
  if (!isSegmentId(segmentId)) throw new Error('Unknown segment.');
  const overrides = { ...(state.overrides || {}) };
  if (override === null || override === undefined || override === 'global') {
    delete overrides[segmentId];
    return { ...state, overrides };
  }
  if (typeof override === 'string') {
    if (!GLOBAL_MODES.includes(override)) throw new Error('Unknown selection mode.');
    overrides[segmentId] = override;
    return { ...state, overrides };
  }
  if (override.mode === 'specific') {
    const entry = state.entries.find(
      (candidate) => candidate.id === override.entryId && candidate.segmentId === segmentId
    );
    if (!entry) throw new Error('That entry does not belong to this segment.');
    overrides[segmentId] = { mode: 'specific', entryId: entry.id };
    return { ...state, overrides };
  }
  if (!GLOBAL_MODES.includes(override.mode)) throw new Error('Unknown selection mode.');
  overrides[segmentId] = override.mode;
  return { ...state, overrides };
}

export function setSetting(state, key, value) {
  const settings = { ...state.settings };
  if (key === 'targetSeconds') {
    const seconds = Number(value);
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > MAX_TARGET_SECONDS) {
      throw new Error('The target must be between 1 second and 24 hours.');
    }
    settings.targetSeconds = seconds;
  } else if (key === 'raceDate') {
    if (!parseLocalDate(value)) throw new Error('Pick a valid race date.');
    settings.raceDate = value;
  } else if (key === 'showRates') {
    settings.showRates = Boolean(value);
  } else if (key === 'selectionMode') {
    if (!GLOBAL_MODES.includes(value)) throw new Error('Unknown selection mode.');
    settings.selectionMode = value;
  } else if (key === 'theme') {
    if (!THEMES.includes(value)) throw new Error('Unknown theme.');
    settings.theme = value;
  } else if (key === 'division') {
    if (!DIVISION_IDS.includes(value)) throw new Error('Unknown division.');
    settings.division = value;
  } else if (key === 'category') {
    if (!CATEGORY_IDS.includes(value)) throw new Error('Unknown category.');
    settings.category = value;
  } else if (key === 'ageGroup') {
    if (!AGE_GROUPS.includes(value)) throw new Error('Unknown age group.');
    settings.ageGroup = value;
  } else {
    throw new Error('Unknown setting: ' + key);
  }
  return { ...state, settings };
}

export function normalizeState(raw, options = {}) {
  const strict = Boolean(options.strict);
  const source = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw new Error('Not a TYRUN data file.');
  }

  const state = emptyState();
  const settings = source.settings && typeof source.settings === 'object' ? source.settings : {};

  const target = Number(settings.targetSeconds);
  if (Number.isInteger(target) && target >= 1 && target <= MAX_TARGET_SECONDS) {
    state.settings.targetSeconds = target;
  } else if (settings.targetSeconds !== undefined && strict) {
    throw new Error('targetSeconds must be a whole number of seconds.');
  }

  if (settings.raceDate !== undefined) {
    if (parseLocalDate(settings.raceDate)) state.settings.raceDate = settings.raceDate;
    else if (strict) throw new Error('raceDate must be a valid YYYY-MM-DD date.');
  }

  if (typeof settings.showRates === 'boolean') state.settings.showRates = settings.showRates;
  else if (settings.showRates !== undefined && strict) throw new Error('showRates must be true or false.');

  if (settings.theme !== undefined) {
    if (THEMES.includes(settings.theme)) state.settings.theme = settings.theme;
    else if (strict) throw new Error('theme must be system, light or dark.');
  } else if (source.theme !== undefined && THEMES.includes(source.theme)) {
    state.settings.theme = source.theme;
  }

  if (settings.division !== undefined) {
    if (DIVISION_IDS.includes(settings.division)) state.settings.division = settings.division;
    else if (strict) throw new Error('division must be pro, open or scaled.');
  }
  if (settings.category !== undefined) {
    if (CATEGORY_IDS.includes(settings.category)) state.settings.category = settings.category;
    else if (strict) throw new Error('category is not a TYRUN category.');
  }
  if (settings.ageGroup !== undefined) {
    if (AGE_GROUPS.includes(settings.ageGroup)) state.settings.ageGroup = settings.ageGroup;
    else if (strict) throw new Error('ageGroup is not a TYRUN age group.');
  }

  if (settings.selectionMode !== undefined) {
    if (GLOBAL_MODES.includes(settings.selectionMode)) {
      state.settings.selectionMode = settings.selectionMode;
    } else if (settings.selectionMode === 'specific') {
      state.settings.selectionMode = 'latest';
    } else if (strict) {
      throw new Error('Unknown selection mode: ' + String(settings.selectionMode));
    }
  }

  if (source.entries !== undefined && source.entries !== null && !Array.isArray(source.entries)) {
    throw new Error('entries must be a list.');
  }

  const seen = new Set();
  const entries = [];
  const list = Array.isArray(source.entries) ? source.entries : [];
  list.forEach((candidate, index) => {
    const label = 'Entry ' + (index + 1);
    if (!candidate || typeof candidate !== 'object') {
      if (strict) throw new Error(label + ' is not an object.');
      return;
    }
    if (!isSegmentId(candidate.segmentId)) {
      if (strict) throw new Error(label + ' has an unknown segment: ' + String(candidate.segmentId));
      return;
    }
    const seconds = Number(candidate.seconds);
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > MAX_SECONDS) {
      if (strict) throw new Error(label + ' has a time outside 1 s to 6 h.');
      return;
    }
    let savedAt = candidate.savedAt;
    if (typeof savedAt !== 'string' || Number.isNaN(Date.parse(savedAt))) {
      if (strict) throw new Error(label + ' has an invalid savedAt date.');
      savedAt = new Date().toISOString();
    }
    let comment = '';
    if (typeof candidate.comment === 'string') {
      if (candidate.comment.length > MAX_COMMENT && strict) {
        throw new Error(label + ' has a comment longer than 200 characters.');
      }
      comment = candidate.comment.slice(0, MAX_COMMENT);
    } else if (candidate.comment !== undefined && strict) {
      throw new Error(label + ' has a comment that is not text.');
    }
    let id = typeof candidate.id === 'string' && candidate.id ? candidate.id : makeId();
    if (seen.has(id)) id = makeId();
    seen.add(id);
    entries.push({ id, segmentId: candidate.segmentId, seconds, savedAt, comment });
  });

  const overrides = {};
  const applyOverride = (segmentId, value) => {
    if (!isSegmentId(segmentId)) return;
    if (typeof value === 'string') {
      if (GLOBAL_MODES.includes(value)) overrides[segmentId] = value;
      return;
    }
    if (!value || typeof value !== 'object') return;
    if (value.mode === 'specific') {
      const entryId = value.entryId;
      const owned = entries.some((entry) => entry.id === entryId && entry.segmentId === segmentId);
      if (owned) overrides[segmentId] = { mode: 'specific', entryId };
      return;
    }
    if (GLOBAL_MODES.includes(value.mode)) overrides[segmentId] = value.mode;
  };

  if (source.overrides && typeof source.overrides === 'object' && !Array.isArray(source.overrides)) {
    for (const [segmentId, value] of Object.entries(source.overrides)) {
      applyOverride(segmentId, value);
    }
  }
  if (Array.isArray(source.segments)) {
    for (const candidate of source.segments) {
      if (!candidate || typeof candidate !== 'object') continue;
      if (candidate.overrideMode) applyOverride(candidate.id, candidate.overrideMode);
    }
  }

  state.entries = entries;
  state.overrides = overrides;
  state.sets = normalizeSets(source.sets, strict);
  return state;
}

function normalizeSets(source, strict) {
  if (source === undefined || source === null) return [];
  if (!Array.isArray(source)) {
    if (strict) throw new Error('sets must be a list.');
    return [];
  }

  const sets = [];
  const seen = new Set();
  source.forEach((candidate, index) => {
    const label = 'Set ' + (index + 1);
    if (!candidate || typeof candidate !== 'object') {
      if (strict) throw new Error(label + ' is not an object.');
      return;
    }
    if (!Array.isArray(candidate.segments) || candidate.segments.length !== 20) {
      if (strict) throw new Error(label + ' must contain all 20 segments.');
      return;
    }
    const rows = [];
    const ids = new Set();
    for (const row of candidate.segments) {
      if (!row || typeof row !== 'object' || !isSegmentId(row.segmentId)) {
        if (strict) throw new Error(label + ' has a segment that is not a TYRUN segment.');
        return;
      }
      if (ids.has(row.segmentId)) {
        if (strict) throw new Error(label + ' repeats a segment.');
        return;
      }
      ids.add(row.segmentId);
      const seconds = Number(row.seconds);
      if (!Number.isInteger(seconds) || seconds < 1 || seconds > MAX_SECONDS) {
        if (strict) throw new Error(label + ' has a time outside 1 s to 6 h.');
        return;
      }
      rows.push({
        segmentId: row.segmentId,
        seconds,
        rateText: typeof row.rateText === 'string' ? row.rateText : '',
        comment: typeof row.comment === 'string' ? row.comment.slice(0, MAX_COMMENT) : '',
      });
    }

    let savedAt = candidate.savedAt;
    if (typeof savedAt !== 'string' || Number.isNaN(Date.parse(savedAt))) {
      if (strict) throw new Error(label + ' has an invalid savedAt date.');
      savedAt = new Date().toISOString();
    }
    const comment = typeof candidate.comment === 'string' ? candidate.comment.slice(0, MAX_COMMENT) : '';
    const profile = typeof candidate.profile === 'string' ? candidate.profile.slice(0, 120) : '';
    const targetSeconds = Number(candidate.targetSeconds);
    let id = typeof candidate.id === 'string' && candidate.id ? candidate.id : makeId('set');
    if (seen.has(id)) id = makeId('set');
    seen.add(id);

    const byKind = { run: 0, workout: 0, transition: 0 };
    let total = 0;
    for (const row of rows) {
      total += row.seconds;
      byKind[getSegment(row.segmentId).kind] += row.seconds;
    }

    sets.push({
      id,
      savedAt,
      comment,
      profile,
      mode: GLOBAL_MODES.includes(candidate.mode) ? candidate.mode : 'best',
      targetSeconds:
        Number.isInteger(targetSeconds) && targetSeconds >= 1 && targetSeconds <= MAX_TARGET_SECONDS
          ? targetSeconds
          : DEFAULT_TARGET_SECONDS,
      total,
      byKind,
      segments: rows,
    });
  });

  sets.sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
  return sets;
}

export function createSet(state, comment = '') {
  const resolved = resolve(state);
  if (!resolved.complete) throw new Error('Fill all 20 segments before saving a set.');

  const segments = resolved.perSegment.map((row) => ({
    segmentId: row.segment.id,
    seconds: row.seconds,
    rateText: row.rate ? row.rate.text : '',
    comment: row.entry && row.entry.comment ? row.entry.comment : '',
  }));

  const set = {
    id: makeId('set'),
    savedAt: new Date().toISOString(),
    comment: String(comment || '').slice(0, MAX_COMMENT),
    profile: profileLabel(state.settings),
    mode: state.settings.selectionMode,
    targetSeconds: state.settings.targetSeconds,
    total: resolved.total,
    byKind: { ...resolved.byKind },
    segments,
  };

  return { ...state, sets: [set].concat(state.sets || []) };
}

export function deleteSet(state, setId) {
  return { ...state, sets: (state.sets || []).filter((set) => set.id !== setId) };
}

export function stateToText(state) {
  return JSON.stringify(state, null, 2) + '\n';
}

export function stateFromText(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error('That file is not valid JSON.');
  }
  return normalizeState(parsed, { strict: true });
}

export function parseReference(raw) {
  let source = raw;
  if (typeof raw === 'string') {
    try {
      source = JSON.parse(raw);
    } catch (error) {
      throw new Error('The reference file is not valid JSON.');
    }
  }
  const list = Array.isArray(source) ? source : source && Array.isArray(source.entries) ? source.entries : null;
  if (!list) throw new Error('The reference file has no entries.');
  if (!list.length) throw new Error('The reference file is empty.');

  return list.map((candidate, index) => {
    const label = 'Reference entry ' + (index + 1);
    if (!candidate || typeof candidate !== 'object' || !isSegmentId(candidate.segmentId)) {
      throw new Error(label + ' is not a TYRUN segment.');
    }
    const seconds = Number(candidate.seconds);
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > MAX_SECONDS) {
      throw new Error(label + ' has an invalid time.');
    }
    const savedAt =
      typeof candidate.savedAt === 'string' && !Number.isNaN(Date.parse(candidate.savedAt))
        ? candidate.savedAt
        : '2026-11-08T14:38:00+01:00';
    return {
      id: makeId(),
      segmentId: candidate.segmentId,
      seconds,
      savedAt,
      comment: typeof candidate.comment === 'string' ? candidate.comment.slice(0, MAX_COMMENT) : '',
    };
  });
}

export function applyReference(state, entries) {
  return { ...state, entries: state.entries.concat(entries) };
}

export function stateSummary(state) {
  const segments = new Set(state.entries.map((entry) => entry.segmentId));
  return {
    entries: state.entries.length,
    segments: segments.size,
    overrides: Object.keys(state.overrides || {}).length,
    sets: (state.sets || []).length,
  };
}
