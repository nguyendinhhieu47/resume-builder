import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSourceImports, stubBrowser } from '../../workspace/__tests__/stub-browser.ts';
import {
  changeAiSettings,
  NO_AI_SETTINGS,
  requestSettings,
  savedProvider,
  storedAiSettings,
  type AiSettings,
} from '../ai-settings.ts';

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
  assert.deepEqual(requestSettings({ ...openai, provider: 'ezcv' }), { provider: 'ezcv', apiKey: '', model: '', baseUrl: '' });
});

test('nothing stored holds a key', () => {
  const stored = storedAiSettings(changeAiSettings(openai, { provider: 'gemini' }, keyOf));
  assert.doesNotMatch(JSON.stringify(stored), /sk-openai|g-key|apiKey/);
});

test('a stored choice stays valid; builtin only when it was chosen', () => {
  assert.equal(savedProvider({}), undefined);
  assert.equal(savedProvider({ provider: 'openai', model: 'x' }), 'openai');
  assert.equal(savedProvider({ provider: 'ollama' }), 'ollama');
  assert.equal(savedProvider({ provider: 'something' as never }), undefined);
  // Before EzCV AI existed this was also what nobody had chosen.
  assert.equal(savedProvider({ provider: 'builtin', model: '', baseUrl: '' }), undefined);
  // Somebody went to another AI and came back.
  assert.equal(savedProvider({ provider: 'builtin', others: { openai: { model: '', baseUrl: '' } } }), 'builtin');
});

test('choosing builtin from now on is a choice, also as the first one', () => {
  const chosen = changeAiSettings(NO_AI_SETTINGS, { provider: 'builtin' }, keyOf);
  const stored = JSON.parse(JSON.stringify(storedAiSettings(chosen)));
  assert.equal(savedProvider(stored), 'builtin');
});

test('a request reads what is stored now, also when another tab has changed it', async (t) => {
  resolveSourceImports();
  const browser = stubBrowser(t);
  browser.signIn({ id: 'ann', rememberMe: true });
  const { getAiSettings, readAiSettings, subscribeAiSettings, updateAiSettings } = await import('../ai-settings-store.ts');
  const { WORKSPACE_KEYS, writeScopedJson } = await import('../../workspace/storage.ts');
  /** `requestChoice` puts the AI that answers in the place of none. */
  const chosenAi = () => requestSettings({ ...readAiSettings(), provider: readAiSettings().provider ?? 'builtin' });
  assert.equal(readAiSettings().provider, undefined);
  updateAiSettings({ provider: 'openai' });
  updateAiSettings({ apiKey: 'sk', model: 'gpt-x', baseUrl: 'https://ai.example.com/v1' });
  assert.deepEqual(chosenAi(), { provider: 'openai', apiKey: 'sk', model: 'gpt-x', baseUrl: 'https://ai.example.com/v1' });
  writeScopedJson(WORKSPACE_KEYS.aiSettings, { provider: 'ollama', model: 'qwen', baseUrl: 'https://o.example.com' });
  assert.deepEqual(chosenAi(), { provider: 'ollama', apiKey: '', model: 'qwen', baseUrl: 'https://o.example.com' });
  // The page is told too: the cost it shows is that of the chosen AI.
  let told = 0;
  const unsubscribe = subscribeAiSettings(() => told++);
  const tell = (key: string) => window.dispatchEvent(Object.assign(new Event('storage'), { key }));
  assert.equal(getAiSettings().provider, 'ollama');
  writeScopedJson(WORKSPACE_KEYS.aiSettings, { provider: 'gemini' });
  tell('ezcv_user:ann:cover_letter_draft_v1');
  assert.deepEqual([told, getAiSettings().provider], [0, 'ollama']);
  tell('ezcv_user:ann:ai_settings_v1');
  assert.deepEqual([told, getAiSettings().provider], [1, 'gemini']);
  unsubscribe();
  tell('ezcv_user:ann:ai_settings_v1');
  assert.equal(told, 1);
  writeScopedJson(WORKSPACE_KEYS.aiSettings, { provider: 'gone', model: 'x' });
  assert.deepEqual(chosenAi(), { provider: 'builtin', apiKey: '', model: '', baseUrl: '' });
});
