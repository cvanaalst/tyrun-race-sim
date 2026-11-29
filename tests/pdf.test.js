import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSetPdf, escapePdfText, sanitizePdfText } from '../src/pdf.js';
import { createSet, setSetting } from '../src/state.js';
import { getSegment } from '../src/segments.js';
import { formatTime } from '../src/format.js';
import { referenceState } from './fixtures/reference.js';

const decode = (bytes) => new TextDecoder('latin1').decode(bytes);

function referenceSet(comment = 'race plan A') {
  let state = setSetting(referenceState(), 'athleteName', 'Chris van Aalst');
  state = createSet(state, comment);
  return state.sets[0];
}

test('the PDF is a valid one-page document', () => {
  const text = decode(buildSetPdf(referenceSet(), { version: '1.02', build: '3', built: '28 Nov 2026' }));
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.endsWith('%%EOF\n'));
  assert.match(text, /\/Type \/Page\b/);
  assert.match(text, /\/Count 1\b/);
  assert.match(text, /startxref\n\d+\n%%EOF/);
});

test('the xref table points at every object', () => {
  const text = decode(buildSetPdf(referenceSet(), {}));
  const xref = text.indexOf('xref\n0 ');
  const startxref = Number(text.slice(text.lastIndexOf('startxref\n') + 10).split('\n')[0]);
  assert.equal(startxref, xref);

  const entries = text.slice(xref).split('\n').slice(3, 9);
  assert.equal(entries.length, 6);
  entries.forEach((entry, index) => {
    const offset = Number(entry.slice(0, 10));
    assert.equal(text.slice(offset, offset + String(index + 1).length + 6), index + 1 + ' 0 obj');
  });
});

test('the PDF lays out the header, totals and all 20 segments', () => {
  const set = referenceSet('race plan A');
  const text = decode(buildSetPdf(set, { version: '1.02', build: '3' }));

  assert.ok(text.includes('TYRUN RACE SIM'));
  assert.ok(text.includes('Chris van Aalst'));
  assert.ok(text.includes('Open - Singles Men - 60+'));
  assert.ok(text.includes('Designed by CvA - Nov 2026'));
  assert.ok(text.includes('Version 1.02 - build 3'));
  assert.ok(text.includes('race plan A'));
  assert.ok(text.includes('Total ' + formatTime(set.total)));

  for (const row of set.segments) {
    assert.ok(text.includes(getSegment(row.segmentId).name), row.segmentId);
  }
  assert.ok(text.includes('reference: TYRUN Den Bosch, bib 351'));
});

test('PDF strings are escaped, never injected', () => {
  assert.equal(escapePdfText('a (b) \\ c'), 'a \\(b\\) \\\\ c');

  const text = decode(buildSetPdf(referenceSet('a (b) \\ c — ok'), {}));
  assert.ok(text.includes('a \\(b\\) \\\\ c - ok'));
});

test('text is reduced to printable ASCII', () => {
  assert.equal(sanitizePdfText('90 m (6 × 15 m)'), '90 m (6 x 15 m)');
  assert.equal(sanitizePdfText('café – 1’30”'), 'cafe - 1\'30"');
  assert.equal(sanitizePdfText('a\nb\tc'), 'a b c');
});

test('long comments are clipped to a single line', () => {
  const text = decode(buildSetPdf(referenceSet('x'.repeat(200)), {}));
  assert.equal(text.includes('x'.repeat(200)), false);
  assert.ok(text.includes('...'));
});
