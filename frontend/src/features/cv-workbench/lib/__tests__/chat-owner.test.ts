/** Whose chat it is: written, read and sent for whoever opened the CV. */

import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import test, { beforeEach, type TestContext } from 'node:test';

import type { AiChatEvent } from '@/contracts/ai.contract';
import { limitRoom, memoryStorage, resolveSourceImports, skipRetryPauses, stubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';
import { stubServer } from '../../../../lib/workspace/__tests__/stub-server.ts';

resolveSourceImports();
// The feature's index also exports components, which Node cannot load; the chat needs none of them.
const credits = (file: string) => new URL(`../../../ai-credits/${file}.ts`, import.meta.url).href;
const CREDITS = ['hooks/use-credits', 'lib/ai-errors', 'lib/find-credit', 'lib/data-notice', 'lib/current-choice']
  .map((file) => `export * from ${JSON.stringify(credits(file))};`)
  .join('');
type Resolve = (specifier: string, context: unknown) => unknown;
/** Missing from the installed `@types/node`. */
const { registerHooks } = nodeModule as unknown as {
  registerHooks: (hooks: { resolve: (specifier: string, context: unknown, next: Resolve) => unknown }) => void;
};
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === '@/features/ai-credits'
      ? { url: `data:text/javascript,${encodeURIComponent(CREDITS)}`, shortCircuit: true }
      : next(specifier, context),
});
const { noteGuestChoice, settleGuestWork } = await import('../../../../lib/workspace/guest-handover.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');
const storage = await import('../../../../lib/workspace/storage.ts');
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');
const { chatSession, followChatId } = await import('../chat-session.ts');
const { loadChat } = await import('../chat-history-store.ts');
const { chatQuestion } = await import('../chat-request.ts');
const { ChatRefusal } = await import('../chat-stream.ts');
const { getAiSettings, updateAiSettings } = await import('../../../../lib/ai/ai-settings-store.ts');

const GUEST = { id: 'guest-0', isAnonymous: true };
const ANN = { id: 'ann', rememberMe: true };
const BOB = { id: 'bob', rememberMe: true };
const line = (text: string) => ({ id: text, role: 'user' as const, text });

beforeEach(() => {
  continueAsGuest();
  storage.clearAllWorkspaceClientData();
});

function setUp(t: TestContext, user: typeof ANN | typeof GUEST) {
  skipRetryPauses(t);
  const browser = stubBrowser(t);
  const server = stubServer(browser);
  server.signIn(user);
  const holding = (text: string) =>
    [browser.local, browser.session].flatMap((area) =>
      Array.from({ length: area.length }, (_, index) => area.key(index)!).filter((key) => area.getItem(key)!.includes(text)));
  const signInElsewhere = (next: typeof ANN, kept: boolean) => {
    noteGuestChoice(kept);
    server.signIn(next);
    settleGuestWork();
  };
  return { browser, server, holding, signInElsewhere };
}

/** Asks and answers; the answer waits for `before`. */
async function ask(session: ReturnType<typeof chatSession>, text: string, before: () => void = () => {}) {
  let sent = 0;
  async function* openReply(): AsyncGenerator<AiChatEvent> {
    sent += 1;
    yield { type: 'delta', delta: `đáp ${text}` };
    before();
    yield { type: 'done' };
  }
  const isSent = await session.ask({ text, attachments: [], openReply });
  return { isSent, sent };
}

test('a reply that ends after the session stays in its author\'s part, and nothing more is sent', async (t) => {
  const { browser, holding } = setUp(t, ANN);
  const session = chatSession('cv', createWorkOwner());
  await ask(session, 'một', () => browser.signIn(null));
  assert.deepEqual(holding('đáp một'), ['ezcv_user:ann:ai_chat_history_v1']);

  for (const user of [null, BOB]) {
    browser.signIn(user);
    assert.deepEqual(await ask(session, 'hai'), { isSent: false, sent: 0 });
    assert.deepEqual(holding('hai'), []);
  }
  browser.signIn(ANN);
  assert.equal((await ask(session, 'ba')).isSent, true);
});

test('the next person does not see the chat of a CV with the same id', async (t) => {
  const { browser, holding } = setUp(t, ANN);
  const anns = chatSession('mẫu', createWorkOwner());
  await ask(anns, 'của Ann');
  browser.signIn(BOB);
  const bobs = chatSession('mẫu', createWorkOwner());
  assert.deepEqual(bobs.getState().messages, []);
  await ask(bobs, 'của Bob');
  anns.edit((messages) => [...messages, line('muộn')]);
  assert.deepEqual([holding('của Bob'), holding('muộn')], [['ezcv_user:bob:ai_chat_history_v1'], []]);
  assert.deepEqual(holding('của Ann'), ['ezcv_user:ann:ai_chat_history_v1']);
});

test('after signing out by choice the CV still open writes and sends nothing', async (t) => {
  const { browser, holding } = setUp(t, ANN);
  const owner = createWorkOwner();
  await ask(chatSession('cv', owner), 'riêng');
  browser.signIn(null);
  storage.clearAllWorkspaceClientData({ isElsewhere: true });
  const session = chatSession('cv', owner);
  assert.deepEqual(session.getState().messages, []);
  assert.deepEqual(await ask(session, 'riêng'), { isSent: false, sent: 0 });
  session.clear()();
  assert.deepEqual([holding('riêng'), holding('cv')], [[], []]);
});

test('a guest\'s chat goes on in the account when it is kept, and nowhere when not', async (t) => {
  for (const kept of [true, false]) {
    storage.clearAllWorkspaceClientData();
    const { holding, signInElsewhere } = setUp(t, GUEST);
    const owner = createWorkOwner();
    await ask(chatSession('cv', owner), 'trước');
    signInElsewhere(ANN, kept);
    storage.clearGuestWorkspaceClientData({ isElsewhere: true });
    const session = chatSession('cv', owner);
    assert.deepEqual(await ask(session, 'sau'), kept ? { isSent: true, sent: 1 } : { isSent: false, sent: 0 });
    session.edit((messages) => [...messages, line('nữa')]);
    const place = kept ? ['ezcv_user:ann:ai_chat_history_v1'] : [];
    assert.deepEqual([holding('trước'), holding('nữa')], [place, place]);
  }
});

test('kept in a tab of its own: the tab that has the chat open does not lose it', async (t) => {
  const { browser, signInElsewhere } = setUp(t, GUEST);
  const owner = createWorkOwner();
  const session = chatSession('cv', owner);
  await ask(session, 'trước');
  // Without "remember me" the account's data is in the storage of the tab that signed in.
  const mine = browser.session;
  browser.session = memoryStorage();
  signInElsewhere({ id: 'ann', rememberMe: false }, true);
  browser.session = mine;
  await ask(session, 'sau');
  const texts = ['trước', 'đáp trước', 'sau', 'đáp sau'];
  assert.deepEqual(session.getState().messages.map((m) => m.text), texts);
  assert.deepEqual(loadChat('cv').map((m) => m.text), texts);
});

test('a guest who starts anew elsewhere does not end the chat that waits for its author', async (t) => {
  const { browser } = setUp(t, ANN);
  const owner = createWorkOwner();
  const session = chatSession('cv', owner);
  await ask(session, 'của Ann');
  browser.signIn(null);
  storage.clearGuestWorkspaceClientData({ isElsewhere: true });
  assert.equal(chatSession('cv', owner), session);
  assert.equal(session.getState().messages.length, 2);
});

test('a chat that moves with a new CV keeps its old copy until the new one is stored', async (t) => {
  const { browser } = setUp(t, ANN);
  const owner = createWorkOwner();
  const session = chatSession('mẫu', owner);
  await ask(session, 'hỏi');
  const old = loadChat('mẫu');
  const giveRoom = limitRoom(browser.local, 0);
  followChatId('mẫu', 'id-moi-dai-hon', owner);
  assert.equal(chatSession('id-moi-dai-hon', owner), session);
  assert.deepEqual([loadChat('mẫu'), loadChat('id-moi-dai-hon')], [old, []]);
  giveRoom();
  await ask(session, 'nữa');
  assert.deepEqual([loadChat('mẫu').length, loadChat('id-moi-dai-hon').length], [0, 4]);
});

test('moving a chat needs no room for two copies', async (t) => {
  const { browser } = setUp(t, ANN);
  const owner = createWorkOwner();
  await ask(chatSession('mẫu', owner), 'x'.repeat(500));
  limitRoom(browser.local, 50);
  followChatId('mẫu', 'id mới', owner);
  assert.deepEqual([loadChat('mẫu').length, loadChat('id mới').length], [0, 2]);
});

test('originals that had to make room in the browser stay in the open chat', async (t) => {
  setUp(t, ANN);
  const session = chatSession('cv', createWorkOwner());
  await ask(session, 'hỏi');
  const undo = { before: {}, after: {}, order: 1 };
  const applied = { id: 'p', kind: 'patch_content' as const, toolName: 'x', summary: '', payload: {}, status: 'applied' as const, undos: [undo] };
  session.edit((messages) => messages.map((m) => (m.role === 'assistant' ? { ...m, proposals: [applied] } : m)));
  const scope = storage.getWorkspaceScope();
  scope.storage?.removeItem(scope.prefix + storage.WORKSPACE_KEYS.aiChatHistory);
  session.refresh();
  assert.deepEqual(session.getState().messages[1].proposals, [applied]);
});

const read = async (owner: ReturnType<typeof createWorkOwner>) => {
  const { openReply } = chatQuestion({ text: 'hỏi', attachments: [], context: {}, owner });
  const events: AiChatEvent[] = [];
  for await (const event of openReply({ history: [], signal: new AbortController().signal })) events.push(event);
  return events;
};
/** The question goes back to the composer, which says that the session has ended. */
const refusedWith = (code: string) => (error: unknown) => {
  assert.ok(error instanceof ChatRefusal);
  assert.equal(error.failure.code, code);
  return true;
};
const CHAT = 'POST /api/v1/ai/chat';

test('a question is not sent for somebody else, also not the second time', async (t) => {
  const { browser, server } = setUp(t, ANN);
  // Chosen, so that no balance has to be read first.
  updateAiSettings({ provider: 'openai' });
  const owner = createWorkOwner();
  browser.signIn(BOB);
  await assert.rejects(read(owner), refusedWith('SESSION_CHANGED'));
  browser.signIn(null);
  await assert.rejects(read(owner), refusedWith('SESSION_ENDED'));
  assert.ok(!browser.requests.includes(CHAT));

  server.signIn(ANN);
  browser.respond = (_method, path) => {
    if (path.endsWith('/refresh')) {
      browser.signIn(BOB);
      return { status: 200 };
    }
    return { status: 401 };
  };
  await assert.rejects(read(owner), refusedWith('SESSION_CHANGED'));
  assert.equal(browser.requests.filter((request) => request === CHAT).length, 1);
});

test('the key of the AI goes when the session runs out, not only when somebody signs out', (t) => {
  const { browser } = setUp(t, ANN);
  updateAiSettings({ provider: 'openai' });
  updateAiSettings({ apiKey: 'sk-ann' });
  browser.signIn(null);
  storage.runSessionEndHooks();
  assert.equal(getAiSettings().apiKey, '');
});
