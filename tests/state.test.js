import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addEntry,
  createSet,
  deleteEntry,
  deleteSet,
  emptyState,
  loadSet,
  normalizeState,
  profileLabel,
  setOverride,
  setSetting,
  stateFromText,
  stateSummary,
  stateToText,
  validateEntry,
} from '../src/state.js';
import { resolve } from '../src/select.js';

import { referenceState, REFERENCE_COMMENT } from './fixtures/reference.js';

test('entry validation rejects zero, negatives, overflow and unknown segments', () => {
  assert.deepEqual(validateEntry({ segmentId: 'bike', seconds: 448 }), { ok: true });
  assert.equal(validateEntry({ segmentId: 'bike', seconds: 0 }).ok, false);
  assert.equal(validateEntry({ segmentId: 'bike', seconds: -4 }).ok, false);
  assert.equal(validateEntry({ segmentId: 'bike', seconds: 4.5 }).ok, false);
  assert.equal(validateEntry({ segmentId: 'bike', seconds: 21601 }).ok, false);
  assert.equal(validateEntry({ segmentId: 'nope', seconds: 10 }).ok, false);
  assert.equal(
    validateEntry({ segmentId: 'bike', seconds: 10, comment: 'x'.repeat(201) }).ok,
    false
  );
});

test('adding an entry keeps the comment and timestamps it', () => {
  const state = addEntry(emptyState(), { segmentId: 'row', seconds: 378, comment: '  first go  ' });
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0].seconds, 378);
  assert.equal(state.entries[0].comment, '  first go  ');
  assert.equal(Number.isNaN(Date.parse(state.entries[0].savedAt)), false);
  assert.throws(() => addEntry(state, { segmentId: 'row', seconds: 0 }), /between 1 second/);
});

test('export and import round-trip entries, overrides and settings', () => {
  let state = addEntry(emptyState(), { segmentId: 'bike', seconds: 448, savedAt: '2026-11-08T10:00:00+01:00' });
  state = addEntry(state, { segmentId: 'bike', seconds: 470, savedAt: '2026-11-09T10:00:00+01:00' });
  state = setSetting(state, 'targetSeconds', 5460);
  state = setSetting(state, 'selectionMode', 'average');
  state = setOverride(state, 'bike', { mode: 'specific', entryId: state.entries[0].id });

  const restored = stateFromText(stateToText(state));
  assert.deepEqual(restored, state);
});

test('strict import rejects malformed data with a readable reason', () => {
  const bad = [
    ['not json', ']'],
    ['not an object', '[]'],
    ['unknown segment', JSON.stringify({ entries: [{ segmentId: 'nope', seconds: 10 }] })],
    ['zero seconds', JSON.stringify({ entries: [{ segmentId: 'row', seconds: 0 }] })],
    ['overflow', JSON.stringify({ entries: [{ segmentId: 'row', seconds: 99999 }] })],
    [
      'long comment',
      JSON.stringify({ entries: [{ segmentId: 'row', seconds: 10, comment: 'x'.repeat(201) }] }),
    ],
    [
      'bad mode',
      JSON.stringify({ settings: { selectionMode: 'golden' }, entries: [] }),
    ],
    [
      'bad date',
      JSON.stringify({ settings: { raceDate: '2027-02-30' }, entries: [] }),
    ],
    ['entries not a list', JSON.stringify({ entries: {} })],
  ];
  for (const [label, text] of bad) {
    assert.throws(() => stateFromText(text), undefined, label);
  }
});

test('lenient loads drop damaged entries instead of failing', () => {
  const state = normalizeState({
    settings: { targetSeconds: 'nope', selectionMode: 'weird' },
    entries: [
      { segmentId: 'row', seconds: 378, savedAt: '2026-11-08T10:00:00+01:00' },
      { segmentId: 'nope', seconds: 30 },
      { segmentId: 'bike', seconds: -1 },
      null,
    ],
  });
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0].segmentId, 'row');
  assert.equal(state.settings.targetSeconds, 5533);
  assert.equal(state.settings.selectionMode, 'best');
});

test('the specification-shaped segments array is honoured for overrides', () => {
  const state = normalizeState({
    segments: [{ id: 'bike', overrideMode: 'worst' }],
    entries: [{ segmentId: 'bike', seconds: 448 }],
  });
  assert.equal(state.overrides.bike, 'worst');
});

test('a specific override pointing at a foreign entry is dropped', () => {
  const state = normalizeState({
    overrides: { row: { mode: 'specific', entryId: 'missing' } },
    entries: [{ id: 'abc', segmentId: 'row', seconds: 378 }],
  });
  assert.equal(state.overrides.row, undefined);
});

test('settings and overrides reject impossible values', () => {
  const state = emptyState();
  assert.throws(() => setSetting(state, 'targetSeconds', 0), /between 1 second/);
  assert.throws(() => setSetting(state, 'raceDate', '2027-13-01'), /valid race date/);
  assert.throws(() => setSetting(state, 'selectionMode', 'specific'), /Unknown selection mode/);
  assert.throws(() => setSetting(state, 'nope', 1), /Unknown setting/);
  assert.throws(() => setOverride(state, 'row', 'specific'), /Unknown selection mode/);
  assert.throws(
    () => setOverride(state, 'row', { mode: 'specific', entryId: 'x' }),
    /does not belong/
  );
});

test('deleting an entry prunes an override that pointed at it', () => {
  const state = addEntry(emptyState(), { segmentId: 'row', seconds: 378 });
  const entryId = state.entries[0].id;
  const pinned = setOverride(state, 'row', { mode: 'specific', entryId });
  assert.deepEqual(pinned.overrides.row, { mode: 'specific', entryId });
  const after = deleteEntry(pinned, entryId);
  assert.equal(after.entries.length, 0);
  assert.deepEqual(after.overrides, {});
});

test('the reference fixture fills all 20 segments and totals 5541 seconds', () => {
  const state = referenceState();
  const resolved = resolve(state);
  assert.equal(state.entries.length, 20);
  assert.equal(resolved.complete, true);
  assert.equal(resolved.total, 5541);
  assert.equal(resolved.filled, 20);
  assert.equal(resolved.byKind.run + resolved.byKind.workout + resolved.byKind.transition, 5541);
  assert.deepEqual(stateSummary(state), { entries: 20, segments: 20, overrides: 0, sets: 0 });
});

test('reference entries carry the bib comment and the November date', () => {
  const state = referenceState();
  assert.equal(state.entries.every((entry) => entry.comment === REFERENCE_COMMENT), true);
  assert.equal(state.entries.every((entry) => entry.savedAt.startsWith('2026-11-08')), true);
});

test('a saved set can be loaded back into the simulation', () => {
  const saved = createSet(referenceState(), 'to reload');
  const set = saved.sets[0];
  const loaded = loadSet(saved, set.id);

  assert.equal(loaded.entries.length, 40);
  assert.equal(resolve(loaded).complete, true);
  assert.equal(resolve(loaded).total, 5541);

  const row = loaded.entries.filter((entry) => entry.segmentId === 'row');
  assert.equal(row.length, 2);
  assert.equal(row.every((entry) => entry.seconds === 378), true);
  assert.equal(row.filter((entry) => entry.savedAt === set.savedAt).length, 1);

  assert.throws(() => loadSet(saved, 'missing'), /no longer in the list/);
});

test('theme defaults to system and is validated', () => {
  const state = emptyState();
  assert.equal(state.settings.theme, 'system');
  assert.equal(setSetting(state, 'theme', 'dark').settings.theme, 'dark');
  assert.throws(() => setSetting(state, 'theme', 'sepia'), /Unknown theme/);
  assert.equal(normalizeState({ settings: { theme: 'light' } }).settings.theme, 'light');
  assert.throws(
    () => stateFromText(JSON.stringify({ settings: { theme: 'sepia' }, entries: [] })),
    /theme/
  );
});

test('saving a set needs all 20 segments', () => {
  assert.throws(() => createSet(emptyState()), /all 20 segments/);
});

test('a saved set captures 20 steps, totals and a comment', () => {
  let state = referenceState();
  state = setSetting(state, 'athleteName', 'Chris van Aalst');
  state = addEntry(state, {
    segmentId: 'row',
    seconds: 379,
    savedAt: '2026-11-29T10:00:00+01:00',
  });
  const saved = createSet(state, '  first sim  ');
  assert.equal(saved.sets.length, 1);

  const set = saved.sets[0];
  assert.equal(set.segments.length, 20);
  assert.equal(set.total, 5541);
  assert.equal(set.comment, '  first sim  ');
  assert.equal(set.mode, 'best');
  assert.equal(set.byKind.run + set.byKind.workout + set.byKind.transition, 5541);
  assert.equal(set.byKind.run, 1031);
  assert.equal(set.profile, 'Open · Singles Men · 60+');
  assert.equal(set.athlete, 'Chris van Aalst');

  const row = set.segments.find((candidate) => candidate.segmentId === 'row');
  assert.equal(row.seconds, 378);
  assert.equal(row.rateText, '3:09/500m');
  assert.equal(row.comment.indexOf('reference:') === 0, true);
});

test('sets can be listed and deleted', () => {
  let state = referenceState();
  state = createSet(state, 'one');
  state = createSet(state, 'two');
  assert.equal(state.sets.length, 2);
  assert.equal(state.sets[0].comment, 'two');

  state = deleteSet(state, state.sets[0].id);
  assert.equal(state.sets.length, 1);
  assert.equal(state.sets[0].comment, 'one');
});

test('importing a set recomputes totals from its segments', () => {
  let state = referenceState();
  state = createSet(state, 'tampered');
  const raw = JSON.parse(stateToText(state));
  raw.sets[0].total = 1;
  raw.sets[0].byKind = { run: 0, workout: 0, transition: 0 };

  const restored = normalizeState(raw);
  assert.equal(restored.sets[0].total, 5541);
  assert.equal(restored.sets[0].byKind.run, 1031);
  assert.equal(restored.sets[0].byKind.workout, 4277);
});

test('a set without all 20 segments is rejected', () => {
  const bad = { sets: [{ segments: [{ segmentId: 'row', seconds: 378 }] }] };
  assert.throws(() => stateFromText(JSON.stringify(bad)), /all 20 segments/);
  assert.equal(normalizeState(bad).sets.length, 0);
});

test('sets survive an export and import', () => {
  let state = referenceState();
  state = setSetting(state, 'theme', 'light');
  state = createSet(state, 'keep me');
  const restored = stateFromText(stateToText(state));
  assert.equal(restored.sets.length, 1);
  assert.equal(restored.sets[0].comment, 'keep me');
  assert.equal(restored.sets[0].total, 5541);
  assert.equal(restored.settings.theme, 'light');
});

test('the athlete category defaults to Open, Singles Men, 60+ and validates', () => {
  const state = emptyState();
  assert.equal(state.settings.division, 'open');
  assert.equal(state.settings.category, 'singles-men');
  assert.equal(state.settings.ageGroup, '60+');
  assert.equal(profileLabel(state.settings), 'Open · Singles Men · 60+');

  let custom = setSetting(state, 'division', 'pro');
  custom = setSetting(custom, 'category', 'doubles-mixed');
  custom = setSetting(custom, 'ageGroup', '40-49');
  assert.equal(profileLabel(custom.settings), 'Pro · Doubles Mixed · 40-49');

  assert.throws(() => setSetting(state, 'division', 'elite'), /Unknown division/);
  assert.throws(() => setSetting(state, 'category', 'singles'), /Unknown category/);
  assert.throws(() => setSetting(state, 'ageGroup', '70+'), /Unknown age group/);
});

test('category values are validated on import and kept when loading', () => {
  assert.throws(
    () => stateFromText(JSON.stringify({ settings: { division: 'elite' } })),
    /division/
  );
  assert.throws(
    () => stateFromText(JSON.stringify({ settings: { category: 'singles' } })),
    /category/
  );
  assert.throws(
    () => stateFromText(JSON.stringify({ settings: { ageGroup: '70+' } })),
    /age group/
  );

  const lenient = normalizeState({ settings: { division: 'elite', ageGroup: '70+' } });
  assert.equal(lenient.settings.division, 'open');
  assert.equal(lenient.settings.ageGroup, '60+');

  const loaded = normalizeState({ settings: { division: 'scaled', category: 'doubles-women', ageGroup: 'U20' } });
  assert.equal(profileLabel(loaded.settings), 'Scaled · Doubles Women · U20');
});

test('a set keeps the category it was saved under', () => {
  let state = referenceState();
  state = setSetting(state, 'division', 'pro');
  state = setSetting(state, 'category', 'doubles-men');
  state = setSetting(state, 'ageGroup', '30-39');
  state = createSet(state, 'pro plan');
  assert.equal(state.sets[0].profile, 'Pro · Doubles Men · 30-39');

  const restored = stateFromText(stateToText(state));
  assert.equal(restored.sets[0].profile, 'Pro · Doubles Men · 30-39');
});

test('the athlete name is trimmed, limited and exported', () => {
  let state = setSetting(emptyState(), 'athleteName', '  Chris van Aalst  ');
  assert.equal(state.settings.athleteName, 'Chris van Aalst');
  assert.throws(() => setSetting(state, 'athleteName', 'x'.repeat(61)), /60 characters/);

  const restored = stateFromText(stateToText(state));
  assert.equal(restored.settings.athleteName, 'Chris van Aalst');

  assert.throws(
    () => stateFromText(JSON.stringify({ settings: { athleteName: 'x'.repeat(61) } })),
    /athleteName/
  );
  assert.equal(normalizeState({ settings: { athleteName: 42 } }).settings.athleteName, '');
});
