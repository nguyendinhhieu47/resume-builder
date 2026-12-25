import assert from 'node:assert/strict';
import test from 'node:test';

import { usesCredit } from '../ezcv-access.ts';
import { guest, overview, refused, registered } from './samples.ts';

test('the cost is named only for EzCV AI, and only where credits are counted', () => {
  const mine = registered(overview());
  assert.equal(usesCredit('ezcv', mine), true);
  for (const other of ['builtin', 'openai', 'gemini', 'ollama'] as const) assert.equal(usesCredit(other, mine), false);
  assert.equal(usesCredit('ezcv', registered(overview({ unlimited: true }))), false);
  assert.equal(usesCredit('ezcv', guest(overview({ unlimited: true }))), false);
  assert.equal(usesCredit('ezcv', registered(refused('AI_NOT_CONFIGURED', { configured: false }))), false);
  // The balance is not read yet, or could not be: a press may cost one.
  assert.equal(usesCredit('ezcv', registered(null)), true);
});
