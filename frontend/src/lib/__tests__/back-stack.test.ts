import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { createBackStack, isBackEntry } from '../back-stack.ts';

/** The history of a tab: `go` moves later, as in a browser. */
function fakeHistory() {
  const listeners = new Set<() => void>();
  const entries: { url: string; state: unknown }[] = [{ url: '/dashboard', state: null }, { url: '/applications', state: { __NA: true } }];
  let at = 1;
  const history = {
    get state() {
      return entries[at].state;
    },
    pushState(state: unknown) {
      entries.splice(at + 1);
      entries.push({ url: entries[at].url, state });
      at++;
    },
    go(delta: number) {
      setTimeout(() => {
        at = Math.max(0, at + delta);
        listeners.forEach((listener) => listener());
      }, 0);
    },
  };
  return {
    history,
    onPop: (listener: () => void) => void listeners.add(listener),
    navigate(url: string) {
      entries.splice(at + 1);
      entries.push({ url, state: null });
      at++;
    },
    get place() {
      return `${entries[at].url} ${at}`;
    },
    get length() {
      return entries.length;
    },
  };
}
/** Timers of one length run in the order they were set, so a busy computer changes nothing here. */
const settle = async () => {
  for (let turn = 0; turn < 10; turn++) await new Promise((resolve) => setTimeout(resolve, 0));
};

let tab: ReturnType<typeof fakeHistory>;
let stack: ReturnType<typeof createBackStack>;
beforeEach(() => {
  tab = fakeHistory();
  stack = createBackStack(tab.history, tab.onPop);
});
const back = async () => {
  tab.history.go(-1);
  await settle();
};

describe('Back with a dialog open', () => {
  it('closes the dialog and stays on the page; the next one leaves it', async () => {
    let closed = 0;
    const release = stack.open(() => {
      closed++;
      release();
    });
    await back();
    assert.deepEqual([closed, tab.place], [1, '/applications 1']);
    await back();
    assert.deepEqual([closed, tab.place], [1, '/dashboard 0']);
  });

  it('closed by its button, it leaves nothing behind for Back', async () => {
    const release = stack.open(() => assert.fail());
    assert.equal(isBackEntry(tab.history.state), true);
    assert.equal((tab.history.state as { __NA?: boolean }).__NA, true, 'what the router keeps there stays');
    release();
    await settle();
    assert.equal(tab.place, '/applications 1');
  });

  it('that wants to stay open, to ask first, is asked every time', async () => {
    let asked = 0;
    const release = stack.open(() => void asked++);
    await back();
    await back();
    assert.deepEqual([asked, tab.place], [2, '/applications 2']);
    release();
    await settle();
    assert.equal(tab.place, '/applications 1');
  });

  it('closes the question on top first, and both together when they close together', async () => {
    let asked = 0;
    const release = stack.open(() => void asked++);
    const releaseQuestion = stack.open(() => releaseQuestion());
    await back();
    assert.deepEqual([asked, tab.place], [0, '/applications 2']);
    const releaseAgain = stack.open(() => assert.fail());
    releaseAgain();
    release();
    await settle();
    assert.equal(tab.place, '/applications 1');
  });

  it('opened again at once, as React does while developing, has one entry', async () => {
    stack.open(() => {})();
    const release = stack.open(() => release());
    await settle();
    assert.equal(tab.place, '/applications 2');
    await back();
    assert.equal(tab.place, '/applications 1');
  });

  it('does not go back from a page that was opened from it', async () => {
    const release = stack.open(() => assert.fail());
    tab.navigate('/cv-builder');
    release();
    await settle();
    assert.equal(tab.place, '/cv-builder 3');
    const next = stack.open(() => next());
    await back();
    assert.equal(tab.place, '/cv-builder 3');
  });
});
