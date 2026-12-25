import assert from 'node:assert/strict';
import test from 'node:test';

import { backLabel, orderPath, returnPath, shopPath } from '../shop-paths.ts';

test('the way back is a page of this app', () => {
  assert.equal(returnPath('/cv-builder?id=7&panel=ai'), '/cv-builder?id=7&panel=ai');
  assert.equal(returnPath('/settings/credits'), '/settings/credits');
  for (const bad of [undefined, null, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', 'javascript:alert(1)', ['/a', '/b']]) {
    assert.equal(returnPath(bad), null, String(bad));
  }
});

test('the way back never leads into the purchase again, nor to signing in', () => {
  for (const loop of ['/pricing', '/pricing?from=%2Fdashboard', '/pricing/', '/settings/credits/orders/o-1', '/login?redirectTo=%2Fa', '/register', '/verify-email']) {
    assert.equal(returnPath(loop), null, loop);
  }
  assert.equal(returnPath('/pricing-guide'), '/pricing-guide');
});

test('the shop remembers the pack and the way back through signing up', () => {
  const path = shopPath('/pricing', { pack: 'medium', from: '/cv-builder?id=7&x=a b' });
  const url = new URL(path, 'http://a');
  assert.equal(url.pathname, '/pricing');
  assert.equal(url.searchParams.get('pack'), 'medium');
  assert.equal(returnPath(url.searchParams.get('from')), '/cv-builder?id=7&x=a b');
  assert.equal(shopPath('/settings/credits', { pack: 'small', from: null }), '/settings/credits?pack=small');
  assert.equal(shopPath('/settings/credits', { pack: null, from: null }), '/settings/credits');
});

test('the order has its own address, with the way back in it', () => {
  assert.equal(orderPath('o-1', null), '/settings/credits/orders/o-1');
  const url = new URL(orderPath('a/../b', '/cv-builder?id=7'), 'http://a');
  assert.equal(url.pathname, '/settings/credits/orders/a%2F..%2Fb');
  assert.equal(url.searchParams.get('from'), '/cv-builder?id=7');
});

test('the way back says where it leads', () => {
  assert.equal(backLabel('/cv-builder?id=7'), 'backToCv');
  assert.equal(backLabel('/cover-letter-builder'), 'backToLetter');
  assert.equal(backLabel('/settings/credits'), 'backToCredits');
  assert.equal(backLabel('/cv-builders'), 'back');
  assert.equal(backLabel('/blog'), 'back');
});
