import assert from 'node:assert/strict';
import test from 'node:test';
import { changeAiSettings, requestSettings, storedAiSettings, type AiSettings } from '../ai-settings.ts';

const keys: Record<string, string> = { openai: 'sk-openai', gemini: 'g-key' };
const keyOf = (provider: string) => keys[provider] ?? '';
const openai: AiSettings = { provider: 'openai', apiKey: 'sk-openai', model: 'gpt-x', baseUrl: 'https://proxy.example' };

test('each provider keeps its own model and address', () => {
  const gemini = changeAiSettings(openai, { provider: 'gemini' }, keyOf);
  assert.deepEqual([gemini.apiKey, gemini.model, gemini.baseUrl], ['g-key', '', '']);
  const back = changeAiSettings(changeAiSettings(gemini, { model: 'flash' }, keyOf), { provider: 'openai' }, keyOf);
  assert.deepEqual([back.apiKey, back.model, back.baseUrl], ['sk-openai', 'gpt-x', 'https://proxy.example']);
  assert.equal(changeAiSettings(back, { provider: 'gemini' }, keyOf).model, 'flash');
});

test('a key only goes to an address that its provider shows', () => {
  assert.equal(requestSettings({ ...openai, provider: 'gemini' }).baseUrl, '');
  assert.equal(requestSettings(openai).baseUrl, 'https://proxy.example');
  assert.deepEqual(requestSettings({ ...openai, provider: 'builtin' }), { provider: 'builtin', apiKey: '', model: '', baseUrl: '' });
  assert.equal(requestSettings({ ...openai, provider: 'ollama' }).apiKey, '');
});

test('nothing stored holds a key', () => {
  const stored = storedAiSettings(changeAiSettings(openai, { provider: 'gemini' }, keyOf));
  assert.doesNotMatch(JSON.stringify(stored), /sk-openai|g-key|apiKey/);
});
