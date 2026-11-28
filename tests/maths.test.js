import test from 'node:test';
import assert from 'node:assert/strict';

import { formatDelta, formatTime, parseDecimal, parseTime } from '../src/format.js';
import { rateFor, rateInputKind, rateTextFor, secondsFromRateText } from '../src/maths.js';
import { getSegment } from '../src/segments.js';

test('times format as m:ss and h:mm:ss', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(9), '0:09');
  assert.equal(formatTime(240), '4:00');
  assert.equal(formatTime(378), '6:18');
  assert.equal(formatTime(3599), '59:59');
  assert.equal(formatTime(3600), '1:00:00');
  assert.equal(formatTime(5533), '1:32:13');
  assert.equal(formatTime(5541), '1:32:21');
});

test('times parse as seconds, m:ss and h:mm:ss', () => {
  assert.equal(parseTime('378'), 378);
  assert.equal(parseTime('6:18'), 378);
  assert.equal(parseTime('1:32:13'), 5533);
  assert.equal(parseTime('92:13'), 5533);
  assert.equal(parseTime('6:78'), null);
  assert.equal(parseTime('1:75:00'), null);
  assert.equal(parseTime('1:2:3:4'), null);
  assert.equal(parseTime(''), null);
  assert.equal(parseTime('abc'), null);
  assert.equal(parseTime('4:0a'), null);
});

test('deltas carry a sign and a zero case', () => {
  assert.equal(formatDelta(-8), '-0:08');
  assert.equal(formatDelta(8), '+0:08');
  assert.equal(formatDelta(0), '0:00');
  assert.equal(formatDelta(-5533), '-1:32:13');
});

test('row split and time stay in sync both ways', () => {
  const row = getSegment('row');
  assert.equal(rateFor(row, 378).text, '3:09/500m');
  assert.equal(rateTextFor(row, 378), '3:09');
  assert.equal(secondsFromRateText(row, '3:09'), 378);
  assert.equal(secondsFromRateText(row, '189'), 378);
  assert.equal(formatTime(secondsFromRateText(row, '3:09')), '6:18');
});

test('run pace and time stay in sync both ways', () => {
  const run = getSegment('run-1');
  assert.equal(rateFor(run, 240).text, '6:40/km');
  assert.equal(rateTextFor(run, 240), '6:40');
  assert.equal(secondsFromRateText(run, '6:40'), 240);
});

test('workout rates are per minute', () => {
  assert.equal(rateFor(getSegment('bike'), 448).text, '10.7 kcal/min');
  assert.equal(rateFor(getSegment('sled-pull'), 523).text, '10.3 m/min');
  assert.equal(rateFor(getSegment('step-ups'), 561).text, '10.7 reps/min');
  assert.equal(rateFor(getSegment('sit-ups'), 402).text, '14.9 reps/min');
  assert.equal(rateFor(getSegment('devil-press'), 896).text, '1.7 reps/min');
  assert.equal(rateFor(getSegment('sandbag'), 724).text, '2.0 yokes/min');
  assert.equal(rateFor(getSegment('ski'), 345).text, '2:53/500m');
});

test('per-minute rates convert back to seconds', () => {
  assert.equal(secondsFromRateText(getSegment('sled-pull'), '10.3'), 524);
  assert.equal(secondsFromRateText(getSegment('step-ups'), '10.7'), 561);
  assert.equal(secondsFromRateText(getSegment('sit-ups'), '15.0'), 400);
  assert.equal(secondsFromRateText(getSegment('devil-press'), '1.7'), 882);
  assert.equal(secondsFromRateText(getSegment('sandbag'), '2.0'), 720);
  assert.equal(secondsFromRateText(getSegment('bike'), '10.7'), 449);
});

test('rate maths refuses zero, missing targets and nonsense', () => {
  assert.equal(rateFor(getSegment('bike'), 0), null);
  assert.equal(rateFor(getSegment('bike'), -5), null);
  assert.equal(rateFor(getSegment('to-w1'), 12), null);
  assert.equal(secondsFromRateText(getSegment('row'), '0:00'), null);
  assert.equal(secondsFromRateText(getSegment('row'), 'nope'), null);
  assert.equal(secondsFromRateText(getSegment('bike'), '0'), null);
  assert.equal(secondsFromRateText(getSegment('to-w1'), '10'), null);
  assert.equal(rateInputKind(getSegment('row')), 'clock');
  assert.equal(rateInputKind(getSegment('run-2')), 'clock');
  assert.equal(rateInputKind(getSegment('bike')), 'decimal');
  assert.equal(rateInputKind(getSegment('step-ups')), 'decimal');
  assert.equal(rateInputKind(getSegment('to-r2')), null);
});

test('decimal rates parse strictly', () => {
  assert.equal(parseDecimal('10.7'), 10.7);
  assert.equal(parseDecimal('10'), 10);
  assert.equal(parseDecimal('10.'), 10);
  assert.equal(parseDecimal('1.234'), null);
  assert.equal(parseDecimal('-1'), null);
  assert.equal(parseDecimal('abc'), null);
  assert.equal(parseDecimal(''), null);
});

test('round trip is stable and lands within a tenth', () => {
  const segments = ['run-1', 'row', 'bike', 'step-ups', 'sled-pull', 'sandbag', 'ski'];
  const secondsList = [45, 240, 378, 448, 561, 724, 896];
  for (const id of segments) {
    const segment = getSegment(id);
    for (const seconds of secondsList) {
      const text = rateTextFor(segment, seconds);
      const back = secondsFromRateText(segment, text);
      assert.ok(back !== null, id + ' at ' + seconds + ' produced ' + text);
      assert.equal(rateTextFor(segment, back), text, id + ' at ' + seconds);
      const drift = Math.abs(back - seconds);
      assert.ok(
        drift <= Math.max(2, Math.round(seconds * 0.1)),
        id + ' at ' + seconds + ' (' + text + ') came back as ' + back
      );
    }
  }
});
