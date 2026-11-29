import test from 'node:test';
import assert from 'node:assert/strict';

import { getSegment, KINDS, SEGMENTS, TOTAL_SEGMENTS } from '../src/segments.js';

test('the race has 20 segments in race order with unique ids', () => {
  assert.equal(SEGMENTS.length, 20);
  assert.equal(TOTAL_SEGMENTS, 20);
  assert.equal(new Set(SEGMENTS.map((segment) => segment.id)).size, 20);
  SEGMENTS.forEach((segment, index) => {
    assert.equal(segment.order, index + 1, segment.id);
    assert.equal(typeof segment.name, 'string');
    assert.notEqual(segment.name.length, 0);
  });
});

test('4 runs, 8 workouts and 8 transitions', () => {
  const counts = { run: 0, workout: 0, transition: 0 };
  for (const segment of SEGMENTS) counts[segment.kind] += 1;
  assert.deepEqual(counts, { run: 4, workout: 8, transition: 8 });
  assert.deepEqual(KINDS, ['run', 'workout', 'transition']);
});

test('targets and rate units match the published standards', () => {
  assert.deepEqual(getSegment('bike'), {
    id: 'bike',
    name: 'ECHO BIKE',
    kind: 'workout',
    standard: '80 kcal',
    target: 80,
    rateUnit: 'kcal/min',
    order: 3,
  });
  assert.equal(getSegment('run-1').target, 600);
  assert.equal(getSegment('run-1').rateUnit, 'min/km');
  assert.equal(getSegment('row').target, 1000);
  assert.equal(getSegment('row').rateUnit, 's/500m');
  assert.equal(getSegment('ski').target, 1000);
  assert.equal(getSegment('devil-press').target, 25);
  assert.equal(getSegment('sandbag').target, 24);
  assert.equal(getSegment('to-finish').name, 'Transition');
  assert.equal(getSegment('nope'), null);

  assert.equal(getSegment('sled-pull').rateUnit, 'm/min');
  assert.equal(getSegment('step-ups').rateUnit, 'reps/min');
  assert.equal(getSegment('sit-ups').rateUnit, 'reps/min');
  assert.equal(getSegment('devil-press').rateUnit, 'reps/min');
  assert.equal(getSegment('sandbag').rateUnit, 'yokes/min');
  assert.equal(getSegment('bike').rateUnit, 'kcal/min');

  for (const segment of SEGMENTS) {
    if (segment.kind === 'transition') {
      assert.equal(segment.name, 'Transition');
      assert.equal(segment.target, null);
      assert.equal(segment.rateUnit, null);
    } else {
      assert.equal(Number.isInteger(segment.target), true, segment.id);
      assert.equal(typeof segment.rateUnit, 'string', segment.id);
    }
  }
});

test('the 20 published splits sum to 5541 seconds', () => {
  const splits = [240, 29, 448, 523, 12, 224, 40, 561, 402, 12, 271, 21, 378, 896, 69, 296, 10, 345, 724, 40];
  assert.equal(splits.length, SEGMENTS.length);
  assert.equal(splits.reduce((total, seconds) => total + seconds, 0), 5541);
});
