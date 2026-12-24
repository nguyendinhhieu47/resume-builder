import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { knownEditor, saveStatusView, signInHref, toolModeAfter } from '../builder-frame.ts';

describe('toolModeAfter', () => {
  it('follows the mode on screen', () => {
    assert.equal(toolModeAfter('design', 'split'), 'design');
  });

  it('keeps the last tool while the preview is open, so closing it goes back there', () => {
    assert.equal(toolModeAfter('preview', 'templates'), 'templates');
  });
});

describe('saveStatusView', () => {
  const view = (over: Partial<Parameters<typeof saveStatusView>[0]>) =>
    saveStatusView({ saveStatus: 'saved', saveErrorKind: null, hasConflict: false, ...over });

  it('gives each state its own words', () => {
    const labels = [
      view({ saveStatus: 'saving' }),
      view({ saveStatus: 'saved' }),
      view({ saveStatus: 'local' }),
      view({ saveStatus: 'error', saveErrorKind: 'other' }),
      view({ saveStatus: 'error', saveErrorKind: 'session' }),
    ].map(({ label }) => label);
    assert.deepEqual(labels, ['saving', 'saved', 'local', 'error', 'session']);
  });

  it('offers to try again when only this device has the edit, or nobody has it', () => {
    assert.equal(view({ saveStatus: 'local' }).action, 'retry');
    assert.equal(view({ saveStatus: 'error', saveErrorKind: 'other' }).action, 'retry');
  });

  it('offers to sign in when the session has ended: trying again cannot help', () => {
    assert.equal(view({ saveStatus: 'error', saveErrorKind: 'session' }).action, 'signIn');
  });

  it('offers nothing while saving, when saved, and while the conflict banner asks', () => {
    assert.equal(view({ saveStatus: 'saving' }).action, null);
    assert.equal(view({ saveStatus: 'saved' }).action, null);
    assert.equal(view({ saveStatus: 'local', hasConflict: true }).action, null);
  });
});

describe('knownEditor', () => {
  it('names an agent that gave its name', () => {
    assert.equal(knownEditor('Claude Code'), 'Claude Code');
  });

  it('is null when nobody knows who made the change, or the server only says it was an agent', () => {
    assert.equal(knownEditor(null), null);
    assert.equal(knownEditor('MCP Agent'), null);
    assert.equal(knownEditor('  '), null);
  });
});

describe('signInHref', () => {
  it('comes back to the same CV', () => {
    assert.equal(signInHref('a b'), `/login?redirectTo=${encodeURIComponent('/cv-builder?id=a%20b')}`);
  });

  it('comes back to the documents without an id', () => {
    assert.equal(signInHref(undefined), `/login?redirectTo=${encodeURIComponent('/dashboard')}`);
  });
});
