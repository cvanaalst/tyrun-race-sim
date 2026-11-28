import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  addEntry,
  applyReference,
  createSet,
  deleteEntry,
  emptyState,
  parseReference,
  stateFromText,
  stateToText,
} from '../src/state.js';
import { resolve, resolveSegment } from '../src/select.js';
import { formatTime } from '../src/format.js';
import { rateFor, secondsFromRateText } from '../src/maths.js';
import { getSegment, SEGMENTS } from '../src/segments.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const seedText = await readFile(join(ROOT, 'data', 'seed.json'), 'utf8');

test('acceptance 1: a fresh install is empty, not seeded', () => {
  const resolved = resolve(emptyState());
  assert.equal(formatTime(resolved.total), '0:00');
  assert.equal(resolved.filled, 0);
  assert.equal(resolved.complete, false);
  assert.equal(resolved.total, 0);
  assert.ok(!Number.isNaN(resolved.total));

  for (const row of resolved.perSegment) {
    assert.equal(row.seconds, null, row.segment.id);
    assert.equal(row.rate, null, row.segment.id);
  }

  const text = stateToText(emptyState());
  assert.equal(text.includes('NaN'), false);
  assert.equal(text.includes('Infinity'), false);
});

test('acceptance 2: the reference run simulates 01:32:21', () => {
  const state = applyReference(emptyState(), parseReference(seedText));
  const resolved = resolve(state);
  assert.equal(resolved.complete, true);
  assert.equal(resolved.total, 5541);
  assert.equal(formatTime(resolved.total), '1:32:21');
  assert.equal(resolved.total - state.settings.targetSeconds, 8);
  assert.equal(
    resolved.byKind.run + resolved.byKind.workout + resolved.byKind.transition,
    resolved.total
  );
});

test('acceptance 3: split and time stay in sync for the rower', () => {
  const row = getSegment('row');
  const fromSplit = secondsFromRateText(row, '189');
  assert.equal(fromSplit, 378);
  assert.equal(formatTime(fromSplit), '6:18');
  assert.equal(rateFor(row, fromSplit).text, '3:09/500m');
  assert.equal(rateFor(row, 378).text, '3:09/500m');
  assert.equal(secondsFromRateText(row, '3:09'), 378);
});

test('acceptance 4: a saved session survives an export and reload', () => {
  let state = addEntry(emptyState(), {
    segmentId: 'bike',
    seconds: 448,
    comment: 'brick after run',
    savedAt: '2026-11-28T11:20:00+01:00',
  });
  state = addEntry(state, { segmentId: 'bike', seconds: 432, savedAt: '2026-11-27T09:00:00+01:00' });
  state = addEntry(state, { segmentId: 'run-1', seconds: 240 });

  const reloaded = stateFromText(stateToText(state));
  assert.deepEqual(reloaded, state);
  assert.equal(reloaded.entries[0].comment, 'brick after run');
  assert.equal(resolve(reloaded).filled, 2);
});

test('acceptance 5: deleting an entry recomputes totals and falls back', () => {
  let state = addEntry(emptyState(), {
    segmentId: 'row',
    seconds: 378,
    savedAt: '2026-11-01T10:00:00+01:00',
  });
  state = addEntry(state, {
    segmentId: 'row',
    seconds: 400,
    savedAt: '2026-11-02T10:00:00+01:00',
  });
  assert.equal(resolve(state).total, 378);

  state = deleteEntry(state, state.entries[0].id);
  const resolved = resolve(state);
  assert.equal(resolved.total, 400);
  assert.equal(resolveSegment('row', state).mode, 'best');
  assert.equal(resolveSegment('row', state).seconds, 400);

  state = deleteEntry(state, state.entries[0].id);
  assert.equal(resolve(state).total, 0);
  assert.equal(resolve(state).filled, 0);
});

test('acceptance 6: the code bundle stays inside 150 KB', async () => {
  const files = [
    'index.html',
    'styles.css',
    'manifest.webmanifest',
    'sw.js',
    'src/segments.js',
    'src/format.js',
    'src/maths.js',
    'src/select.js',
    'src/state.js',
    'src/persist.js',
    'src/main.js',
    'src/views/dom.js',
    'src/views/keypad.js',
    'src/views/list.js',
    'src/views/totals.js',
    'src/views/detail.js',
    'src/views/settings.js',
  ];
  let bytes = 0;
  for (const file of files) {
    bytes += (await readFile(join(ROOT, file))).length;
  }
  assert.ok(bytes < 150 * 1024, 'code bundle is ' + Math.round(bytes / 1024) + ' KB');
  assert.equal(SEGMENTS.length, 20);
});

test('acceptance 7: modes and overrides keep the sub-totals honest', () => {
  let state = applyReference(emptyState(), parseReference(seedText));
  state = addEntry(state, {
    segmentId: 'row',
    seconds: 360,
    savedAt: '2026-11-29T10:00:00+01:00',
  });

  const best = resolve(state);
  assert.equal(best.total, 5541 - 18);
  assert.equal(best.byKind.run + best.byKind.workout + best.byKind.transition, best.total);

  const worst = { ...state, overrides: { row: 'worst' } };
  assert.equal(resolve(worst).total, 5541);

  const latest = { ...state, overrides: { row: 'latest' } };
  assert.equal(resolve(latest).total, 5541 - 18);

  const average = { ...state, overrides: { row: 'average' } };
  assert.equal(resolve(average).total, 5541 - 18 + 9);

  for (const variant of [best, resolve(worst), resolve(latest), resolve(average)]) {
    assert.equal(
      variant.byKind.run + variant.byKind.workout + variant.byKind.transition,
      variant.total
    );
    assert.equal(variant.complete, true);
  }
});

test('acceptance 8: a saved set is a printable 20-step snapshot', () => {
  let state = applyReference(emptyState(), parseReference(seedText));
  state = createSet(state, 'race plan A');
  const set = state.sets[0];

  assert.equal(set.segments.length, 20);
  assert.equal(new Set(set.segments.map((row) => row.segmentId)).size, 20);
  assert.equal(set.total, 5541);
  assert.equal(set.byKind.run + set.byKind.workout + set.byKind.transition, set.total);
  assert.equal(set.profile, 'Open · Singles Men · 60+');
  assert.equal(set.segments.every((row) => row.comment.length > 0), true);
  assert.equal(
    set.segments
      .filter((row) => getSegment(row.segmentId).kind !== 'transition')
      .every((row) => row.rateText.length > 0),
    true
  );
  assert.equal(
    set.segments
      .filter((row) => getSegment(row.segmentId).kind === 'transition')
      .every((row) => row.rateText === ''),
    true
  );
});
