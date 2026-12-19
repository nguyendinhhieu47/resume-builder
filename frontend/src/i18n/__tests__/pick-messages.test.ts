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

  it('returns an empty object when nothing matches', () => {
    assert.deepEqual(pickMessages({ a: { x: '1' } }, []), {});
  });
});
