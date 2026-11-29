import { addEntry, emptyState } from '../../src/state.js';

export const REFERENCE_COMMENT = 'reference: TYRUN Den Bosch, bib 351';

export const REFERENCE_SPLITS = [
  ['run-1', 240],
  ['to-w1', 29],
  ['bike', 448],
  ['sled-pull', 523],
  ['to-r2', 12],
  ['run-2', 224],
  ['to-w3', 40],
  ['step-ups', 561],
  ['sit-ups', 402],
  ['to-r3', 12],
  ['run-3', 271],
  ['to-w5', 21],
  ['row', 378],
  ['devil-press', 896],
  ['to-r4', 69],
  ['run-4', 296],
  ['to-w7', 10],
  ['ski', 345],
  ['sandbag', 724],
  ['to-finish', 40],
];

export function referenceState() {
  return REFERENCE_SPLITS.reduce(
    (state, [segmentId, seconds]) =>
      addEntry(state, {
        segmentId,
        seconds,
        savedAt: '2026-11-08T14:38:00+01:00',
        comment: REFERENCE_COMMENT,
      }),
    emptyState()
  );
}
