import assert from 'node:assert/strict';
import test from 'node:test';

import { stubBrowser } from './stub-browser.ts';
import { clearWorkspaceFor } from '../ended-workspace.ts';
import {
  MASCOT_KEY,
  clearAllWorkspaceClientData,
  clearGuestWorkspaceClientData,
  setSharedPcMode,
} from '../storage.ts';

for (const [name, clear] of [
  ['signing out', clearAllWorkspaceClientData],
  ['ending a guest session', clearGuestWorkspaceClientData],
] as const) {
  test(`${name} lets the next person be greeted`, (t) => {
    const { local, session } = stubBrowser(t);
    local.setItem(MASCOT_KEY, 'old');
    session.setItem(MASCOT_KEY, 'old');
    clear();
    assert.equal(local.getItem(MASCOT_KEY), null);
    assert.equal(session.getItem(MASCOT_KEY), null);
  });

  test(`${name} in another tab leaves what the next person has answered`, (t) => {
    const { local, session } = stubBrowser(t);
    local.setItem(MASCOT_KEY, 'next');
    session.setItem(MASCOT_KEY, 'old');
    clear({ isElsewhere: true });
    assert.equal(local.getItem(MASCOT_KEY), 'next');
    assert.equal(session.getItem(MASCOT_KEY), null);
  });
}

test('a session that ran out is still the same person', (t) => {
  const { local } = stubBrowser(t);
  local.setItem(MASCOT_KEY, 'mine');
  clearWorkspaceFor('expired');
  assert.equal(local.getItem(MASCOT_KEY), 'mine');
});

test('on a shared computer it lasts as long as the session', (t) => {
  const { local, session } = stubBrowser(t);
  local.setItem(MASCOT_KEY, 'mine');
  assert.equal(setSharedPcMode(true), true);
  assert.deepEqual([local.getItem(MASCOT_KEY), session.getItem(MASCOT_KEY)], [null, 'mine']);
  assert.equal(setSharedPcMode(false), true);
  assert.deepEqual([local.getItem(MASCOT_KEY), session.getItem(MASCOT_KEY)], ['mine', null]);
});
