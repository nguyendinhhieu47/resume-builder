import assert from 'node:assert/strict';
import test from 'node:test';

import { accountLink, hasOwnShell, linkCurrent } from '../site-nav.ts';

test('the workspace and the editors bring their own header', () => {
  for (const path of ['/dashboard', '/dashboard/templates', '/applications', '/settings/integrations', '/settings/credits', '/cv-builder', '/cover-letter-builder']) {
    assert.equal(hasOwnShell(path), true, path);
  }
});

test('public pages show the site header', () => {
  for (const path of ['/', '/templates', '/pricing', '/blog', '/blog/a', '/login', '/register', '/r/kassa/demo', '/dashboards']) {
    assert.equal(hasOwnShell(path), false, path);
  }
});

test('a link is current on its own page', () => {
  assert.equal(linkCurrent('/', '/'), 'page');
  assert.equal(linkCurrent('/blog', '/blog'), 'page');
});

test('a link is marked, but not as the page itself, on the pages below it', () => {
  assert.equal(linkCurrent('/blog/cv-structure', '/blog'), 'true');
});

test('home is not current everywhere, nor a path that only starts the same', () => {
  assert.equal(linkCurrent('/blog', '/'), undefined);
  assert.equal(linkCurrent('/templates-old', '/templates'), undefined);
  assert.equal(linkCurrent('/login', '/blog'), undefined);
});

test('the account link follows the session', () => {
  assert.deepEqual(accountLink(null), { kind: 'signed-out', href: '/login' });
  assert.deepEqual(accountLink({ isAnonymous: true }), { kind: 'guest', href: '/register' });
  assert.deepEqual(accountLink({ isAnonymous: false }), { kind: 'signed-in', href: '/dashboard' });
  assert.deepEqual(accountLink({}), { kind: 'signed-in', href: '/dashboard' });
});
