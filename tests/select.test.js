import test from 'node:test';
import assert from 'node:assert/strict';

import { addEntry, deleteEntry, emptyState } from '../src/state.js';
import { resolve, resolveSegment } from '../src/select.js';

function seeded(entries) {
  return entries.reduce((state, entry) => addEntry(state, entry), emptyState());
}

function withMode(state, selectionMode) {
  return { ...state, settings: { ...state.settings, selectionMode } };
}

test('a fresh state resolves to an empty simulation', () => {
  const resolved = resolve(emptyState());
  assert.equal(resolved.total, 0);
  assert.equal(resolved.filled, 0);
  assert.equal(resolved.complete, false);
  assert.deepEqual(resolved.byKind, { run: 0, workout: 0, transition: 0 });
  assert.equal(
    resolved.perSegment.every((row) => row.seconds === null && row.rate === null),
    true
  );
});

test('the four global modes pick from one segment', () => {
  const state = seeded([
    { segmentId: 'bike', seconds: 400, savedAt: '2026-11-01T10:00:00+01:00' },
    { segmentId: 'bike', seconds: 500, savedAt: '2026-11-02T10:00:00+01:00' },
    { segmentId: 'bike', seconds: 450, savedAt: '2026-11-03T10:00:00+01:00' },
  ]);

  assert.equal(resolveSegment('bike', withMode(state, 'best')).seconds, 400);
  assert.equal(resolveSegment('bike', withMode(state, 'worst')).seconds, 500);
  assert.equal(resolveSegment('bike', withMode(state, 'average')).seconds, 450);
  assert.equal(resolveSegment('bike', withMode(state, 'latest')).seconds, 450);
});

test('average rounds to the nearest second', () => {
  const state = seeded([
    { segmentId: 'row', seconds: 378, savedAt: '2026-11-01T10:00:00+01:00' },
    { segmentId: 'row', seconds: 381, savedAt: '2026-11-02T10:00:00+01:00' },
  ]);
  assert.equal(resolveSegment('row', withMode(state, 'average')).seconds, 380);
});

test('a specific entry can be pinned per segment', () => {
  const state = seeded([
    { segmentId: 'row', seconds: 378, savedAt: '2026-11-01T10:00:00+01:00' },
    { segmentId: 'row', seconds: 400, savedAt: '2026-11-02T10:00:00+01:00' },
  ]);
  const slow = state.entries[1];
  const pinned = { ...state, overrides: { row: { mode: 'specific', entryId: slow.id } } };
  const row = resolveSegment('row', pinned);
  assert.equal(row.seconds, 400);
  assert.equal(row.mode, 'specific');
  assert.equal(row.entryId, slow.id);
});

test('an override beats the global mode and leaves other segments alone', () => {
  const state = seeded([
    { segmentId: 'bike', seconds: 400, savedAt: '2026-11-01T10:00:00+01:00' },
    { segmentId: 'bike', seconds: 500, savedAt: '2026-11-02T10:00:00+01:00' },
    { segmentId: 'run-1', seconds: 240, savedAt: '2026-11-01T10:00:00+01:00' },
    { segmentId: 'run-1', seconds: 260, savedAt: '2026-11-02T10:00:00+01:00' },
  ]);
  const overridden = { ...withMode(state, 'best'), overrides: { bike: 'worst' } };
  const resolved = resolve(overridden);
  const bike = resolved.perSegment.find((row) => row.segment.id === 'bike');
  const run = resolved.perSegment.find((row) => row.segment.id === 'run-1');
  assert.equal(bike.seconds, 500);
  assert.equal(bike.mode, 'worst');
  assert.equal(run.seconds, 240);
  assert.equal(run.mode, 'best');
  assert.equal(resolved.overrideCount, 1);
});

test('deleting a pinned entry clears the override and falls back', () => {
  const state = seeded([
    { segmentId: 'row', seconds: 378, savedAt: '2026-11-01T10:00:00+01:00' },
    { segmentId: 'row', seconds: 400, savedAt: '2026-11-02T10:00:00+01:00' },
  ]);
  const pinnedEntry = state.entries[0];
  const pinned = { ...state, overrides: { row: { mode: 'specific', entryId: pinnedEntry.id } } };
  assert.equal(resolveSegment('row', pinned).seconds, 378);

  const after = deleteEntry(pinned, pinnedEntry.id);
  assert.equal(after.overrides.row, undefined);
  const row = resolveSegment('row', after);
  assert.equal(row.mode, 'best');
  assert.equal(row.seconds, 400);
});

test('sub-totals always add back to the total', () => {
  const base = seeded([
    { segmentId: 'run-1', seconds: 240 },
    { segmentId: 'run-2', seconds: 250 },
    { segmentId: 'bike', seconds: 448 },
    { segmentId: 'row', seconds: 378 },
    { segmentId: 'to-w1', seconds: 29 },
    { segmentId: 'to-r2', seconds: 12 },
  ]);

  for (const mode of ['best', 'worst', 'average', 'latest']) {
    const resolved = resolve(withMode(base, mode));
    const sum = resolved.byKind.run + resolved.byKind.workout + resolved.byKind.transition;
    assert.equal(sum, resolved.total, mode);
    assert.equal(resolved.filled, 6);
    assert.equal(resolved.complete, false);
  }
});

test('average changes the total by exactly the half difference with two entries', () => {
  const state = seeded([
    { segmentId: 'row', seconds: 378, savedAt: '2026-11-01T10:00:00+01:00' },
    { segmentId: 'row', seconds: 382, savedAt: '2026-11-02T10:00:00+01:00' },
  ]);
  const best = resolve(withMode(state, 'best'));
  const average = resolve(withMode(state, 'average'));
  assert.equal(best.total, 378);
  assert.equal(average.total, 380);
  assert.equal(average.total - best.total, (382 - 378) / 2);
});

test('a segment with no entries shows no rate, not Infinity', () => {
  const state = seeded([{ segmentId: 'bike', seconds: 448 }]);
  const resolved = resolve(state);
  const row = resolved.perSegment.find((candidate) => candidate.segment.id === 'row');
  assert.equal(row.seconds, null);
  assert.equal(row.rate, null);
  assert.equal(resolved.perSegment.filter((candidate) => candidate.rate !== null).length, 1);
});
