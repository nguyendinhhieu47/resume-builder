import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearByokKeys,
  getByokKey,
  migrateLegacyApiKey,
  setByokKey,
  stripPersistedApiKey,
} from '../byok-key-store.ts';

test('keys round trip per provider and clear', () => {
  clearByokKeys();
  setByokKey('openai', 'k1');
  setByokKey('gemini', 'k2');
  assert.equal(getByokKey('openai'), 'k1');
  assert.equal(getByokKey('gemini'), 'k2');
  assert.equal(getByokKey('ollama'), '');
  clearByokKeys();
  assert.equal(getByokKey('openai'), '');
});

test('stripPersistedApiKey removes apiKey and keeps the rest', () => {
  const out = stripPersistedApiKey({ provider: 'openai', apiKey: 'k', model: 'm' });
  assert.equal('apiKey' in out, false);
  assert.deepEqual(out, { provider: 'openai', model: 'm' });
});

test('migrateLegacyApiKey moves a persisted key into memory once', () => {
  clearByokKeys();
  const first = migrateLegacyApiKey({ provider: 'openai', apiKey: 'legacy', model: 'm' });
  assert.equal(first.migrated, true);
  assert.equal('apiKey' in first.settings, false);
  assert.equal(getByokKey('openai'), 'legacy');
  const second = migrateLegacyApiKey({ provider: 'openai', model: 'm' });
  assert.equal(second.migrated, false);
  assert.equal(getByokKey('openai'), 'legacy');
  clearByokKeys();
});
