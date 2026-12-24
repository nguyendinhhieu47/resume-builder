import assert from 'node:assert/strict';
import test from 'node:test';

import { pickNextStep } from '../next-step.ts';
import { makeDoc, makeLetter } from './make-doc.ts';

test('no résumés: nothing to do, also when there are cover letters', () => {
  assert.deepEqual(pickNextStep([]), { kind: 'none' });
  assert.deepEqual(pickNextStep([makeLetter('letter')]), { kind: 'none' });
});

test('improve picks the highest score below 85 and counts the rest', () => {
  const close = makeDoc('close', { atsScore: 84 });
  const docs = [
    makeDoc('low', { atsScore: 40 }),
    close,
    makeDoc('ready', { atsScore: 85 }),
    makeDoc('unscored'),
  ];
  assert.deepEqual(pickNextStep(docs), { kind: 'improve', doc: close, ready: 1, needsWork: 2 });
});

test('on a tie improve picks the newest, wherever it is in the list', () => {
  const older = makeDoc('older', { atsScore: 72, updatedAt: '2026-12-20T08:00:00.000Z' });
  const newer = makeDoc('newer', { atsScore: 72, updatedAt: '2026-12-21T08:00:00.000Z' });
  for (const docs of [[older, newer], [newer, older]]) {
    const step = pickNextStep(docs);
    assert.equal(step.kind === 'improve' && step.doc.id, 'newer');
  }
});

test('a score of 0 is a real, low score', () => {
  const zero = makeDoc('zero', { atsScore: 0 });
  assert.deepEqual(pickNextStep([zero, makeDoc('unscored')]), {
    kind: 'improve',
    doc: zero,
    ready: 0,
    needsWork: 1,
  });
});

test('a cover letter is never the next step, even with a score', () => {
  const step = pickNextStep([makeLetter('letter', { atsScore: 60 }), makeDoc('ready', { atsScore: 90 })]);
  assert.deepEqual(step, { kind: 'apply', ready: 1 });
});

test('only unscored or ready résumés: score the newest unscored one', () => {
  const newest = makeDoc('newest', { updatedAt: '2026-12-22T08:00:00.000Z' });
  const docs = [makeDoc('old'), newest, makeDoc('ready', { atsScore: 92, updatedAt: '2026-12-23T08:00:00.000Z' })];
  assert.deepEqual(pickNextStep(docs), { kind: 'score', doc: newest, ready: 1 });
});

test('all ready: apply', () => {
  assert.deepEqual(pickNextStep([makeDoc('a', { atsScore: 85 }), makeDoc('b', { atsScore: 100 })]), {
    kind: 'apply',
    ready: 2,
  });
});
