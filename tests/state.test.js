import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  addEntry,
  applyReference,
  deleteEntry,
  emptyState,
  normalizeState,
  parseReference,
  setOverride,
  setSetting,
  stateFromText,
  stateSummary,
  stateToText,
  validateEntry,
} from '../src/state.js';
import { resolve } from '../src/select.js';

const seedText = await readFile(new URL('../data/seed.json', import.meta.url), 'utf8');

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

test('the reference run is 20 entries totalling 5541 seconds', () => {
  const entries = parseReference(seedText);
  assert.equal(entries.length, 20);
  const total = entries.reduce((sum, entry) => sum + entry.seconds, 0);
  assert.equal(total, 5541);

  const state = applyReference(emptyState(), entries);
  const resolved = resolve(state);
  assert.equal(resolved.complete, true);
  assert.equal(resolved.total, 5541);
  assert.equal(resolved.filled, 20);
  assert.equal(resolved.byKind.run + resolved.byKind.workout + resolved.byKind.transition, 5541);
  assert.deepEqual(stateSummary(state), { entries: 20, segments: 20, overrides: 0 });
});

test('reference entries carry the bib comment and the November date', () => {
  const entries = parseReference(seedText);
  assert.equal(entries.every((entry) => entry.comment === 'reference: TYRUN Den Bosch, bib 351'), true);
  assert.equal(entries.every((entry) => entry.savedAt.startsWith('2026-11-08')), true);
});

test('a broken reference file is rejected', () => {
  assert.throws(() => parseReference('nope'), /valid JSON/);
  assert.throws(() => parseReference({ hello: 1 }), /no entries/);
  assert.throws(() => parseReference({ entries: [] }), /empty/);
  assert.throws(() => parseReference({ entries: [{ segmentId: 'nope', seconds: 5 }] }), /not a TYRUN segment/);
});
