import assert from 'node:assert/strict';
import test from 'node:test';

import { createPressHold } from '../press-hold.ts';

function setUp() {
  let isTyping = true;
  let tasks: Array<() => void> = [];
  const changes: boolean[] = [];
  const hold = createPressHold({
    isTyping: () => isTyping,
    onChange: (isHeld) => changes.push(isHeld),
    later: (run) => tasks.push(run),
  });
  return {
    hold,
    changes,
    blur: () => {
      isTyping = false;
    },
    /** The tasks the browser runs after the event. */
    settle: () => {
      const due = tasks;
      tasks = [];
      due.forEach((run) => run());
    },
  };
}

test('a mouse press that leaves a text field holds until its click is over', () => {
  const { hold, changes, blur, settle } = setUp();
  hold.start();
  hold.start(); // mousedown, right after pointerdown
  blur();
  settle();
  assert.deepEqual(changes, [true]);
  hold.end();
  assert.deepEqual(changes, [true], 'the click comes in the task of the release');
  settle();
  assert.deepEqual(changes, [true, false]);
});

test('a tap, which leaves the field only after the finger is up, holds until its click too', () => {
  const { hold, changes, blur, settle } = setUp();
  hold.start();
  hold.end();
  hold.start();
  blur();
  settle(); // left over from the finger: the mouse events of the tap have begun
  assert.equal(changes.at(-1), true);
  hold.end();
  assert.equal(changes.at(-1), true);
  settle();
  assert.equal(changes.at(-1), false);
});

test('a press while nobody types holds nothing', () => {
  const { hold, changes, blur, settle } = setUp();
  blur();
  hold.start();
  hold.end();
  settle();
  assert.deepEqual(changes, []);
});
