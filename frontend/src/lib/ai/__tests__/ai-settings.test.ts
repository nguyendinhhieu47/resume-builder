import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSourceImports, stubBrowser } from '../../workspace/__tests__/stub-browser.ts';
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

test('a request reads what is stored now, also when another tab has changed it', async (t) => {
  resolveSourceImports();
  const browser = stubBrowser(t);
  browser.signIn({ id: 'ann', rememberMe: true });
  const { updateAiSettings, chosenAi } = await import('../ai-settings-store.ts');
  const { WORKSPACE_KEYS, writeScopedJson } = await import('../../workspace/storage.ts');
  assert.equal(chosenAi().provider, 'builtin');
  updateAiSettings({ provider: 'openai' });
  updateAiSettings({ apiKey: 'sk', model: 'gpt-x', baseUrl: 'https://ai.example.com/v1' });
  assert.deepEqual(chosenAi(), { provider: 'openai', apiKey: 'sk', model: 'gpt-x', baseUrl: 'https://ai.example.com/v1' });
  writeScopedJson(WORKSPACE_KEYS.aiSettings, { provider: 'ollama', model: 'qwen', baseUrl: 'https://o.example.com' });
  assert.deepEqual(chosenAi(), { provider: 'ollama', apiKey: '', model: 'qwen', baseUrl: 'https://o.example.com' });
  writeScopedJson(WORKSPACE_KEYS.aiSettings, { provider: 'gone', model: 'x' });
  assert.deepEqual(chosenAi(), { provider: 'builtin', apiKey: '', model: '', baseUrl: '' });
});
