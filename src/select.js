import { getSegment, SEGMENTS } from './segments.js';
import { rateFor } from './maths.js';

export const MODES = ['best', 'worst', 'average', 'latest', 'specific'];

export const GLOBAL_MODES = ['best', 'worst', 'average', 'latest'];

export const MODE_LABELS = {
  best: 'Best',
  worst: 'Worst',
  average: 'Average',
  latest: 'Latest',
  specific: 'Specific entry',
};

export const MODE_SHORT = {
  best: 'best',
  worst: 'worst',
  average: 'avg',
  latest: 'latest',
  specific: 'pick',
};

export function entriesForSegment(state, segmentId) {
  return state.entries.filter((entry) => entry.segmentId === segmentId);
}

function latestFirst(entries) {
  return entries.slice().sort((a, b) => {
    const delta = new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime();
    if (delta !== 0) return delta;
    return String(b.id).localeCompare(String(a.id));
  });
}

function pick(entries, mode) {
  if (!entries.length) return null;
  if (mode === 'average') {
    const sum = entries.reduce((total, entry) => total + entry.seconds, 0);
    return { seconds: Math.round(sum / entries.length), entryId: null, entry: null };
  }
  if (mode === 'latest') {
    const entry = latestFirst(entries)[0];
    return { seconds: entry.seconds, entryId: entry.id, entry };
  }
  const sorted = entries.slice().sort((a, b) => {
    if (a.seconds !== b.seconds) return mode === 'best' ? a.seconds - b.seconds : b.seconds - a.seconds;
    const delta = new Date(a.savedAt).getTime() - new Date(b.savedAt).getTime();
    if (delta !== 0) return delta;
    return String(a.id).localeCompare(String(b.id));
  });
  const entry = sorted[0];
  return { seconds: entry.seconds, entryId: entry.id, entry };
}

export function resolveSegment(segmentId, state) {
  const segment = getSegment(segmentId);
  const entries = entriesForSegment(state, segmentId);
  const override = state.overrides[segmentId] || null;
  const overrideMode = typeof override === 'string' ? override : override && override.mode;
  const globalMode = state.settings.selectionMode === 'specific' ? 'latest' : state.settings.selectionMode;
  let mode = overrideMode || globalMode;
  let entryId = override && typeof override === 'object' ? override.entryId || null : null;
  let seconds = null;
  let entry = null;

  if (entries.length) {
    if (mode === 'specific') {
      const found = entries.find((candidate) => candidate.id === entryId);
      if (found) {
        seconds = found.seconds;
        entry = found;
      } else {
        mode = globalMode;
        entryId = null;
        const chosen = pick(entries, globalMode);
        seconds = chosen ? chosen.seconds : null;
        entry = chosen ? chosen.entry : null;
      }
    } else {
      const chosen = pick(entries, mode);
      seconds = chosen ? chosen.seconds : null;
      if (chosen) {
        entryId = chosen.entryId;
        entry = chosen.entry;
      }
    }
  } else {
    entryId = null;
  }

  return {
    segment,
    entries,
    seconds,
    mode,
    entryId,
    entry,
    override,
    rate: seconds === null ? null : rateFor(segment, seconds),
  };
}

export function resolve(state) {
  const perSegment = SEGMENTS.map((segment) => resolveSegment(segment.id, state));
  const byKind = { run: 0, workout: 0, transition: 0 };
  let total = 0;
  let filled = 0;

  for (const row of perSegment) {
    if (row.seconds === null) continue;
    total += row.seconds;
    filled += 1;
    byKind[row.segment.kind] += row.seconds;
  }

  return {
    perSegment,
    total,
    byKind,
    filled,
    complete: filled === SEGMENTS.length,
    overrideCount: Object.keys(state.overrides || {}).length,
  };
}

export function bestAndWorst(entries) {
  if (!entries.length) return { best: null, worst: null };
  const sorted = entries.slice().sort((a, b) => a.seconds - b.seconds);
  return { best: sorted[0], worst: sorted[sorted.length - 1] };
}
