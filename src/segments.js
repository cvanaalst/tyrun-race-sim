export const SEGMENTS = [
  { id: 'run-1', name: '1st run', kind: 'run', standard: '600 m', target: 600, rateUnit: 'min/km', order: 1 },
  { id: 'to-w1', name: 'Transition', kind: 'transition', standard: '—', target: null, rateUnit: null, order: 2 },
  { id: 'bike', name: 'ECHO BIKE', kind: 'workout', standard: '80 kcal', target: 80, rateUnit: 'kcal/min', order: 3 },
  { id: 'sled-pull', name: 'SEATED SLED PULL', kind: 'workout', standard: '90 m (6 × 15 m)', target: 90, rateUnit: 'm/min', order: 4 },
  { id: 'to-r2', name: 'Transition', kind: 'transition', standard: '—', target: null, rateUnit: null, order: 5 },
  { id: 'run-2', name: '2nd run', kind: 'run', standard: '600 m', target: 600, rateUnit: 'min/km', order: 6 },
  { id: 'to-w3', name: 'Transition', kind: 'transition', standard: '—', target: null, rateUnit: null, order: 7 },
  { id: 'step-ups', name: 'WEIGHTED STEP UPS', kind: 'workout', standard: '100 reps, 2 × 10 kg, 20" box', target: 100, rateUnit: 'reps/min', order: 8 },
  { id: 'sit-ups', name: 'MEDBALL AB MAT SIT UPS', kind: 'workout', standard: '100 reps, 6 kg', target: 100, rateUnit: 'reps/min', order: 9 },
  { id: 'to-r3', name: 'Transition', kind: 'transition', standard: '—', target: null, rateUnit: null, order: 10 },
  { id: 'run-3', name: '3rd run', kind: 'run', standard: '600 m', target: 600, rateUnit: 'min/km', order: 11 },
  { id: 'to-w5', name: 'Transition', kind: 'transition', standard: '—', target: null, rateUnit: null, order: 12 },
  { id: 'row', name: 'ROW', kind: 'workout', standard: '1,000 m', target: 1000, rateUnit: 's/500m', order: 13 },
  { id: 'devil-press', name: 'DEVIL PRESS', kind: 'workout', standard: '100 m course, 25 reps, 2 × 10 kg', target: 25, rateUnit: 'reps/min', order: 14 },
  { id: 'to-r4', name: 'Transition', kind: 'transition', standard: '—', target: null, rateUnit: null, order: 15 },
  { id: 'run-4', name: '4th run', kind: 'run', standard: '600 m', target: 600, rateUnit: 'min/km', order: 16 },
  { id: 'to-w7', name: 'Transition', kind: 'transition', standard: '—', target: null, rateUnit: null, order: 17 },
  { id: 'ski', name: 'SKI', kind: 'workout', standard: '1,000 m', target: 1000, rateUnit: 's/500m', order: 18 },
  { id: 'sandbag', name: 'SANDBAG CARRY OVER THE YOKE', kind: 'workout', standard: '100 m, 24 yokes, 50 kg', target: 24, rateUnit: 'yokes/min', order: 19 },
  { id: 'to-finish', name: 'Transition', kind: 'transition', standard: '—', target: null, rateUnit: null, order: 20 },
];

export const SEGMENT_BY_ID = new Map(SEGMENTS.map((segment) => [segment.id, segment]));

export const KINDS = ['run', 'workout', 'transition'];

export const KIND_LABELS = { run: 'Running', workout: 'Workouts', transition: 'Transitions' };

export const TOTAL_SEGMENTS = SEGMENTS.length;

export const RACE_DATE = '2027-02-07';

export const LEADERBOARD_URL = 'https://results.tyrun.com/leaderboard/event/e1-kortrijk';

export const DEFAULT_TARGET_SECONDS = 5533;

export function getSegment(segmentId) {
  return SEGMENT_BY_ID.get(segmentId) || null;
}

export function isSegmentId(segmentId) {
  return SEGMENT_BY_ID.has(segmentId);
}
