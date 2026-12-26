import assert from 'node:assert/strict';
import test from 'node:test';

import { NEW_HERE } from '../../../../lib/mascot/memory.ts';
import {
  TOUR,
  canGreet,
  endsGreeting,
  guideReducer,
  isEscapeForGuide,
  type GuideEvent,
  type GuideState,
} from '../guide-flow.ts';

const idle = { kind: 'idle' } as const;
const run = (state: GuideState, ...events: GuideEvent[]) => events.reduce(guideReducer, state);

test('the greeting asks once how to address people, then invites', () => {
  assert.deepEqual(run(idle, { type: 'greet', asksAddress: true }), { kind: 'greeting', step: 'address' });
  assert.deepEqual(run(idle, { type: 'greet', asksAddress: true }, { type: 'addressed' }), {
    kind: 'greeting',
    step: 'invite',
  });
  assert.deepEqual(run(idle, { type: 'greet', asksAddress: false }), { kind: 'greeting', step: 'invite' });
});

test('a greeting does not take the place of what somebody opened', () => {
  assert.deepEqual(run({ kind: 'tip' }, { type: 'greet', asksAddress: true }), { kind: 'tip' });
});

test('what makes the greeting the last one', () => {
  const greeting = { kind: 'greeting', step: 'invite' } as const;
  for (const type of ['startTour', 'close', 'typed', 'toggle'] as const) {
    assert.equal(endsGreeting(greeting, { type }), true, type);
    assert.equal(endsGreeting(idle, { type }), false, type);
  }
  assert.equal(endsGreeting(greeting, { type: 'away' }), false);
  assert.equal(endsGreeting({ kind: 'greeting', step: 'address' }, { type: 'addressed' }), false);
  assert.deepEqual(run(greeting, { type: 'away' }), idle);
  assert.deepEqual(run(greeting, { type: 'typed' }), idle);
});

test('typing closes the greeting, but not a tip somebody asked for', () => {
  assert.deepEqual(run({ kind: 'tip' }, { type: 'typed' }), { kind: 'tip' });
});

test('a press opens the tip and closes it again', () => {
  assert.deepEqual(run(idle, { type: 'toggle' }), { kind: 'tip' });
  assert.deepEqual(run(idle, { type: 'toggle' }, { type: 'toggle' }), idle);
});

test('four stops, then the tour is over, and one press too many does nothing', () => {
  let state = run(idle, { type: 'startTour' });
  const seen: string[] = [];
  while (state.kind === 'tour') {
    seen.push(state.stop);
    state = run(state, { type: 'next' });
  }
  assert.deepEqual(seen, ['sections', 'templates', 'check', 'pdf']);
  assert.deepEqual(run(state, { type: 'next' }), idle);
});

test('a stop that is not on the screen is left out and not counted', () => {
  const start = run(idle, { type: 'startTour' }, { type: 'stopsSeen', stops: ['templates', 'pdf'] });
  assert.deepEqual(start, { kind: 'tour', stops: ['templates', 'pdf'], stop: 'templates' });
  const atCheck = { kind: 'tour', stops: TOUR, stop: 'check' } as const;
  assert.deepEqual(run(atCheck, { type: 'stopsSeen', stops: ['sections', 'templates', 'pdf'] }), {
    kind: 'tour',
    stops: ['sections', 'templates', 'pdf'],
    stop: 'pdf',
  });
  assert.deepEqual(run(atCheck, { type: 'stopsSeen', stops: ['sections'] }), idle);
  assert.deepEqual(run(atCheck, { type: 'stopsSeen', stops: [] }), idle);
});

test('when there is no greeting', () => {
  const input = { memory: NEW_HERE, mode: 'split', isTrashed: false, hasConflict: false } as const;
  assert.equal(canGreet(input), true);
  assert.equal(canGreet({ ...input, mode: 'templates' }), true);
  for (const patch of [
    { mode: 'ai' },
    { mode: 'preview' },
    { isTrashed: true },
    { hasConflict: true },
    { memory: { ...NEW_HERE, hasMet: true } },
    { memory: { ...NEW_HERE, isHidden: true } },
  ] as const) {
    assert.equal(canGreet({ ...input, ...patch }), false, JSON.stringify(patch));
  }
});

test('Esc that belongs to something else is left alone', () => {
  const key = { key: 'Escape', defaultPrevented: false, isComposing: false };
  assert.equal(isEscapeForGuide(key), true);
  assert.equal(isEscapeForGuide({ ...key, defaultPrevented: true }), false);
  assert.equal(isEscapeForGuide({ ...key, isComposing: true }), false);
  assert.equal(isEscapeForGuide({ ...key, key: 'a' }), false);
});
