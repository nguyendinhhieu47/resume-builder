import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { pickMessages } from '../pick-messages.ts';

describe('pickMessages', () => {
  it('keeps only the requested namespaces', () => {
    const messages = { a: { x: '1' }, b: { y: '2' } };
    assert.deepEqual(pickMessages(messages, ['a']), { a: { x: '1' } });
  });

  it('ignores unknown namespaces', () => {
    const messages = { a: { x: '1' } };
    assert.deepEqual(pickMessages(messages, ['a', 'missing']), { a: { x: '1' } });
  });

  it('takes groups of a namespace, together with whole ones', () => {
    const messages = { a: { x: { k: '1' }, y: { k: '2' }, z: { k: '3' } }, b: { y: '2' } };
    assert.deepEqual(pickMessages(messages, ['a.x', 'b', 'a.z', 'a.none', 'none.x']), { a: { x: { k: '1' }, z: { k: '3' } }, b: { y: '2' } });
    assert.deepEqual(pickMessages(messages, ['a', 'a.x']), { a: messages.a });
    assert.deepEqual(pickMessages(messages, ['a.x', 'a']), { a: messages.a });
  });

  it('returns an empty object when nothing matches', () => {
    assert.deepEqual(pickMessages({ a: { x: '1' } }, []), {});
  });
});
