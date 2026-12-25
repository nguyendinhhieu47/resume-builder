import assert from 'node:assert/strict';
import test from 'node:test';
import type { AiChatEvent } from '../../../../contracts/ai.contract.ts';
import { recordDocumentMoves } from '../../../../lib/workspace/document-moves.ts';
import {
  clearAllWorkspaceClientData,
  clearGuestWorkspaceClientData,
  getWorkspaceScope,
  moveDocumentScopedData,
  WORKSPACE_KEYS,
} from '../../../../lib/workspace/storage.ts';
import { readScopeJson } from '../../../../lib/workspace/scope-storage.ts';
import { createWorkOwner } from '../../../../lib/workspace/work-owner.ts';
import { withBrowser } from '../../../../lib/workspace/__tests__/browser-env.ts';
import { loadChat, saveChat, wasCleared } from '../chat-history-store.ts';
import {
  chatSession as openChat, ChatSession, followChatId as followId, keepChats, subscribeChats, type ReplyRequest,
} from '../chat-session.ts';
import type { AiFailure } from '@/features/ai-credits';
import { ChatRefusal } from '../chat-stream.ts';

const chatSession = (key: string) => openChat(key, createWorkOwner());
const followChatId = (from: string, to: string) => followId(from, to, createWorkOwner());

/** A reply that arrives piece by piece, when the test says so. */
function stubReply() {
  const queue: AiChatEvent[] = [];
  let wake = () => {};
  let isOver = false;
  let error: unknown;
  const requests: ReplyRequest[] = [];
  async function* open(request: ReplyRequest): AsyncGenerator<AiChatEvent> {
    requests.push(request);
    request.signal.addEventListener('abort', () => wake());
    for (;;) {
      if (request.signal.aborted) throw new DOMException('stopped', 'AbortError');
      const next = queue.shift();
      if (next) yield next;
      else if (error) throw error;
      else if (isOver) return;
      else await new Promise<void>((resolve) => (wake = resolve));
    }
  }
  return {
    open,
    requests,
    send: (...events: AiChatEvent[]) => {
      queue.push(...events);
      wake();
    },
    end: (failure?: unknown) => {
      error = failure;
      isOver = true;
      wake();
    },
  };
}

const texts = (key: string) => loadChat(key).map((m) => m.text);
const shown = (key: string) => chatSession(key).getState().messages.map((m) => m.text);

test('a sentence that the built-in rules quote in their answer is marked as a model', async () => {
  await withBrowser('', async () => {
    const markOf = async (key: string, delta: string, provider: AiChatEvent['provider']) => {
      const reply = stubReply();
      const done = chatSession(key).ask({ text: 'Viết lại', attachments: [], provider: 'builtin', openReply: reply.open });
      reply.send({ type: 'delta', delta, provider }, { type: 'done', provider });
      reply.end();
      await done;
      return loadChat(key)[1].isModelText;
    };
    assert.equal(await markOf('q1', 'Gợi ý viết lại:\n> Led the team.\n', 'builtin'), true);
    assert.equal(await markOf('q2', '> Led the team.\n', 'builtin'), true);
    assert.equal(await markOf('q3', 'Điểm ATS: 73/100.\n', 'builtin'), undefined);
    assert.equal(await markOf('q4', '> Led the team.\n', 'openai'), undefined);
  });
});

test('a panel opened again while a reply is on its way shows it, and the next message keeps it', async () => {
  await withBrowser('', async () => {
    const first = stubReply();
    const closePanel = subscribeChats(() => {});
    const turn = chatSession('reopen').ask({ text: 'câu một', attachments: [], openReply: first.open });
    closePanel();

    let updates = 0;
    const close = subscribeChats(() => (updates += 1));
    chatSession('reopen').refresh();
    assert.equal(chatSession('reopen').getState().isRunning, true);
    assert.deepEqual(shown('reopen'), ['câu một', '']);

    first.send({ type: 'delta', delta: 'trả lời một' }, { type: 'done' });
    first.end();
    await turn;
    assert.ok(updates > 0);
    assert.deepEqual(shown('reopen'), ['câu một', 'trả lời một']);

    const second = stubReply();
    const next = chatSession('reopen').ask({ text: 'câu hai', attachments: [], openReply: second.open });
    assert.deepEqual(second.requests[0].history.map((m) => m.content), ['câu một', 'trả lời một', 'câu hai']);
    second.send({ type: 'delta', delta: 'trả lời hai' }, { type: 'done' });
    second.end();
    await next;
    assert.deepEqual(texts('reopen'), ['câu một', 'trả lời một', 'câu hai', 'trả lời hai']);
    close();
  });
});

test('a running reply follows a CV that gets another id', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const turn = chatSession('move-old').ask({ text: 'hỏi', attachments: [], openReply: reply.open });
    moveDocumentScopedData('move-old', 'move-new');
    recordDocumentMoves([{ id: 'move-old', to: 'move-new', updatedAt: null }]);
    assert.equal(chatSession('move-new'), chatSession('move-old'));
    reply.send({ type: 'delta', delta: 'đáp' }, { type: 'done' });
    reply.end();
    await turn;
    assert.deepEqual(shown('move-new'), ['hỏi', 'đáp']);
    assert.deepEqual(texts('move-new'), ['hỏi', 'đáp']);
  });
});

test('a first save gives the open chat its id', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const turn = chatSession('unsaved').ask({ text: 'hỏi', attachments: [], openReply: reply.open });
    assert.deepEqual(shown('saved-id'), []);
    followChatId('unsaved', 'saved-id');
    reply.send({ type: 'delta', delta: 'đáp' }, { type: 'done' });
    reply.end();
    await turn;
    assert.deepEqual(shown('saved-id'), ['hỏi', 'đáp']);
    assert.deepEqual(texts('saved-id'), ['hỏi', 'đáp']);
    assert.deepEqual(texts('unsaved'), []);
  });
});

test('stopping keeps what had arrived, and nothing later is added', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const session = chatSession('stop');
    const turn = session.ask({ text: 'hỏi', attachments: [], openReply: reply.open });
    reply.send({ type: 'delta', delta: 'một nửa' });
    await new Promise((resolve) => setTimeout(resolve, 30));
    session.stop();
    reply.send({ type: 'delta', delta: ' còn lại' });
    await turn;
    await new Promise((resolve) => setTimeout(resolve, 30));
    const last = loadChat('stop')[1] as { text: string; notice?: string };
    assert.equal(last.text, 'một nửa');
    assert.equal(last.notice, 'stopped');
    assert.equal(session.getState().isRunning, false);
  });
});

test('a second message waits its turn: it is not sent while a reply is running', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const session = chatSession('double');
    const turn = session.ask({ text: 'một', attachments: [], openReply: reply.open });
    assert.equal(await session.ask({ text: 'hai', attachments: [], openReply: reply.open }), false);
    reply.send({ type: 'done' });
    reply.end();
    assert.equal(await turn, true);
    assert.equal(reply.requests.length, 1);
  });
});

test('failures leave a reason to translate, never the raw message', async () => {
  await withBrowser('', async () => {
    const cases: Array<[AiChatEvent[], unknown, string]> = [
      [[], new TypeError('sk-secret leaked'), 'failed'],
      [[{ type: 'delta', delta: 'dở' }], new TypeError('sk-secret leaked'), 'cut'],
      [[{ type: 'error', error: 'AI provider request failed for sk-secret' }], undefined, 'provider'],
      [[{ type: 'delta', delta: 'dở' }], undefined, 'cut'],
    ];
    for (const [index, [events, failure, notice]] of cases.entries()) {
      const key = `fail-${index}`;
      const reply = stubReply();
      const turn = chatSession(key).ask({ text: 'hỏi', attachments: [], provider: 'openai', openReply: reply.open });
      reply.send(...events);
      reply.end(failure);
      await turn;
      assert.equal(chatSession(key).getState().messages[1].notice, notice);
      assert.doesNotMatch(JSON.stringify(loadChat(key)), /sk-secret/);
    }
  });
});

test('says so when the built-in rules answered for another provider', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const turn = chatSession('fallback').ask({
      text: 'hỏi', attachments: [], provider: 'openai', openReply: reply.open,
    });
    reply.send({ type: 'delta', delta: 'đáp', provider: 'builtin' }, { type: 'done', provider: 'builtin' });
    reply.end();
    await turn;
    assert.equal(chatSession('fallback').getState().messages[1].insteadOf, 'openai');
  });
});

test('proposals arrive pending, with the text they were made from and without the copy of the result', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const turn = chatSession('prop').ask({ text: 'hỏi', attachments: [], openReply: reply.open });
    reply.send(
      { type: 'proposal', proposal: { id: 'prop_1', kind: 'patch_content', toolName: 'x', summary: 's', before: { a: 1 }, after: { a: 2 }, payload: { skills: [] } } },
      { type: 'done' },
    );
    reply.end();
    await turn;
    const [proposal] = loadChat('prop')[1].proposals ?? [];
    assert.equal(proposal.status, 'pending');
    assert.deepEqual(proposal.before, { a: 1 });
    assert.ok(!('after' in proposal));
  });
});

test('clearing can be undone, and stops the reply on its way', async () => {
  await withBrowser('', async () => {
    saveChat('clear', [{ id: 'm1', role: 'user', text: 'cũ' }]);
    const reply = stubReply();
    const session = chatSession('clear');
    const turn = session.ask({ text: 'mới', attachments: [], openReply: reply.open });
    const restore = session.clear();
    await turn;
    assert.deepEqual(texts('clear'), []);
    restore();
    assert.deepEqual(texts('clear'), ['cũ', 'mới', '']); // The last one is marked as stopped.
    assert.equal(chatSession('clear').getState().isRunning, false);
  });
});

test('a cleared chat comes back once, in front, also while a reply is running', async () => {
  await withBrowser('', async () => {
    saveChat('restore', [{ id: 'm1', role: 'user', text: 'cũ' }]);
    const session = chatSession('restore');
    const restore = session.clear();
    const reply = stubReply();
    const turn = session.ask({ text: 'mới', attachments: [], openReply: reply.open });
    reply.send({ type: 'delta', delta: 'đáp' });
    await new Promise((resolve) => setTimeout(resolve, 30));
    restore();
    restore();
    assert.deepEqual(shown('restore'), ['cũ', 'mới', 'đáp']);
    reply.send({ type: 'delta', delta: ' xong' }, { type: 'done' });
    reply.end();
    await turn;
    restore();
    assert.deepEqual(shown('restore'), ['cũ', 'mới', 'đáp xong']);
    assert.deepEqual(texts('restore'), ['cũ', 'mới', 'đáp xong']);
    assert.equal(session.getState().messages[2].notice, undefined);
  });
});

test('an older proposal applied while a reply runs is stored at once', async () => {
  await withBrowser('', async () => {
    const old = { id: 'p1', kind: 'patch_content' as const, toolName: 'x', summary: 's', payload: {}, status: 'pending' as const };
    saveChat('during', [{ id: 'm1', role: 'assistant', text: 'cũ', proposals: [old] }]);
    const reply = stubReply();
    const session = chatSession('during');
    const turn = session.ask({ text: 'mới', attachments: [], openReply: reply.open });
    session.setProposal('m1', 'p1', { status: 'applied', undos: [{ before: {}, after: {}, order: 1 }] });
    const stored = loadChat('during');
    assert.equal(stored[0].proposals?.[0].status, 'applied');
    assert.ok(stored[0].proposals?.[0].undos);
    // Should the page be reloaded now, the reply is one that was cut off.
    assert.equal(stored[2].notice, 'cut');
    assert.equal(session.getState().messages[2].notice, undefined);
    reply.send({ type: 'delta', delta: 'đáp' }, { type: 'done' });
    reply.end();
    await turn;
    assert.equal(loadChat('during')[2].notice, undefined);
  });
});

test('after signing out nothing of the chat is left or written, whatever was still open', async () => {
  await withBrowser('', async ({ localStorage }) => {
    const p1 = { id: 'p1', kind: 'create_application' as const, toolName: 'x', summary: 's', payload: {}, status: 'pending' as const };
    saveChat('out', [{ id: 'm1', role: 'assistant', text: 'riêng tư', proposals: [p1] }]);
    const session = chatSession('out');
    const restore = session.clear();
    restore();
    const late = session.clear();
    restore();
    session.update({ draft: 'chưa gửi' });
    const reply = stubReply();
    const turn = session.ask({ text: 'riêng tư', attachments: [], openReply: reply.open });
    clearAllWorkspaceClientData();
    assert.deepEqual([session.getState().messages, session.getState().draft, session.getState().isRunning], [[], '', false]);

    late();
    session.setProposal('m1', 'p1', { status: 'applied', createdResourceId: 'x' });
    session.update({ applying: ['m1/p1'], draft: 'riêng tư' });
    session.stop();
    reply.send({ type: 'delta', delta: 'riêng tư' }, { type: 'done' });
    reply.end();
    await turn;
    assert.equal(await session.ask({ text: 'riêng tư', attachments: [], openReply: reply.open }), false);
    chatSession('out').setProposal('m1', 'p1', { status: 'applied' });

    assert.deepEqual(session.getState().messages, []);
    assert.equal(session.getState().draft, '');
    assert.deepEqual(shown('out'), []);
    const disk = Array.from({ length: localStorage.length }, (_, i) => localStorage.getItem(localStorage.key(i) ?? ''));
    assert.doesNotMatch(disk.join('\n'), /riêng tư/);
    assert.deepEqual(texts('out'), []);
  });
});

test('an idle chat picks up what another tab stored; one the browser could not store stays', async () => {
  await withBrowser('', async ({ localStorage }) => {
    const session = chatSession('tabs');
    saveChat('tabs', [{ id: 'm1', role: 'user', text: 'tab kia' }]);
    session.refresh();
    assert.deepEqual(shown('tabs'), ['tab kia']);

    localStorage.full = true;
    const reply = stubReply();
    const turn = session.ask({ text: 'hỏi', attachments: [], openReply: reply.open });
    reply.send({ type: 'delta', delta: 'đáp' }, { type: 'done' });
    reply.end();
    await turn;
    session.refresh();
    assert.deepEqual(shown('tabs'), ['tab kia', 'hỏi', 'đáp']);
  });
});

test('the thread on screen does not shrink when the browser keeps less of it', async () => {
  await withBrowser('', async ({ localStorage }) => {
    const session = chatSession('short');
    const line = (id: string) => ({ id, role: 'user' as const, text: id });
    const lines = Array.from({ length: 20 }, (_, i) => line(`m${i}`));
    const write = localStorage.setItem;
    localStorage.setItem = function (key: string, value: string) {
      if (value.length > 700) throw new DOMException('full', 'QuotaExceededError');
      write.call(this, key, value);
    };
    session.edit(() => lines);
    assert.equal(texts('short').length, 12);
    session.refresh();
    assert.deepEqual(shown('short'), lines.map((m) => m.text));

    // Another tab, opened later, knows the last twelve and goes on from there.
    saveChat('short', [...loadChat('short').slice(0, -1), { ...line('m19'), text: 'sửa' }, line('mới')].slice(-4));
    session.refresh();
    assert.deepEqual(shown('short'), [...lines.slice(0, 19).map((m) => m.text), 'sửa', 'mới']);

    // All of it had to make room for a document.
    localStorage.clear();
    session.refresh();
    assert.equal(shown('short').length, 21);

    // Cleared in the other tab.
    saveChat('short', []);
    session.refresh();
    assert.deepEqual(shown('short'), []);
  });
});

test('a chat cleared after it had made room does not come back in another tab', async () => {
  await withBrowser('', async ({ localStorage }) => {
    const session = chatSession('gone');
    const lines = ['một', 'hai'].map((text) => ({ id: text, role: 'user' as const, text }));
    session.edit(() => lines);
    localStorage.clear();
    session.clear();
    assert.deepEqual(shown('gone'), []);
    // What a tab that still shows it goes by.
    assert.equal(wasCleared('gone', getWorkspaceScope(), lines), true);

    // A chat that was empty all along leaves no trace of the CV.
    chatSession('never').clear();
    const chats = readScopeJson(getWorkspaceScope(), WORKSPACE_KEYS.aiChatHistory, {});
    assert.deepEqual(chats, { gone: [] });
  });
});

test('clearing the workspace ends every chat and a late reply is not stored', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const turn = chatSession('wipe').ask({ text: 'riêng tư', attachments: [], openReply: reply.open });
    clearGuestWorkspaceClientData();
    reply.send({ type: 'delta', delta: 'muộn' });
    await turn;
    assert.deepEqual(shown('wipe'), []);
    assert.deepEqual(texts('wipe'), []);
  });
});

test('files are sent with their text but not kept in the chat', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const file = { id: 'f1', name: 'jd.txt', size: 3, content: 'abc' };
    const turn = chatSession('files').ask({ text: '', attachments: [file], openReply: reply.open });
    reply.send({ type: 'done' });
    reply.end();
    await turn;
    assert.deepEqual(loadChat('files')[0].attachments, [{ id: 'f1', name: 'jd.txt', size: 3 }]);
  });
});

const refusal = (code: string): AiFailure => ({ code, provider: 'ezcv', resumesAt: null, credit: 'none', seen: null });
const later = () => new Promise((resolve) => setTimeout(resolve, 30));

test('a question refused before it starts goes back to the composer with its files', async () => {
  await withBrowser('', async () => {
    saveChat('refused', [{ id: 'm1', role: 'user', text: 'cũ' }]);
    const session = chatSession('refused');
    const file = { id: 'f1', name: 'jd.txt', size: 3, content: 'abc' };
    const reply = stubReply();
    const turn = session.ask({ text: 'viết lại giúp mình', attachments: [file], openReply: reply.open });
    session.update({ draft: 'và ngắn hơn', attachments: [{ id: 'f2', name: 'b.txt', size: 1, content: 'b' }] });
    reply.end(new ChatRefusal(refusal('CREDITS_EXHAUSTED')));
    await turn;
    const state = session.getState();
    assert.deepEqual(shown('refused'), ['cũ']);
    assert.deepEqual(texts('refused'), ['cũ']);
    // What was typed while waiting is kept, after it.
    assert.equal(state.draft, 'viết lại giúp mình\nvà ngắn hơn');
    assert.deepEqual(state.attachments.map(({ id, content }) => [id, content]), [['f1', 'abc'], ['f2', 'b']]);
    assert.deepEqual([state.refusal?.code, state.isRunning, state.settledId], ['CREDITS_EXHAUSTED', false, null]);

    // The same question refused again is not written twice.
    const again = stubReply();
    const second = session.ask({ text: 'viết lại giúp mình\nvà ngắn hơn', attachments: [], openReply: again.open });
    assert.equal(session.getState().refusal, null);
    again.end(new ChatRefusal(refusal('AI_BUSY')));
    await second;
    assert.equal(session.getState().draft, 'viết lại giúp mình\nvà ngắn hơn');
    session.clear();
    assert.equal(session.getState().refusal, null);

    // Being part of another word is not being there.
    session.update({ draft: 'look' });
    const short = stubReply();
    const third = session.ask({ text: 'ok', attachments: [], openReply: short.open });
    short.end(new ChatRefusal(refusal('AI_BUSY')));
    await third;
    assert.equal(session.getState().draft, 'ok\nlook');
  });
});

/** The page is loaded again: what was in memory is gone. */
const reload = (key: string) => new ChatSession(key, createWorkOwner()).getState();

test('a page that goes while the answer runs keeps the question, and says that the credit is not known', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    let provider: 'ezcv' | undefined = undefined;
    const turn = chatSession('gone').ask({
      text: 'hỏi', attachments: [], openReply: reply.open,
      get provider() { return provider; },
    });
    // Nothing was sent yet, so no credit was taken.
    assert.deepEqual(reload('gone').messages.map(({ text, notice, credit }) => [text, notice, credit]), [
      ['hỏi', undefined, undefined], ['', 'cut', undefined]]);
    provider = 'ezcv';
    reply.requests[0].onSend?.();
    assert.deepEqual(reload('gone').messages.map(({ credit }) => credit), [undefined, 'unknown']);
    assert.equal(chatSession('gone').getState().messages[1].notice, undefined);

    // What had arrived when the page was left is there, too.
    reply.send({ type: 'delta', delta: 'một nửa' });
    await later();
    keepChats();
    assert.deepEqual(reload('gone').messages.map(({ text }) => text), ['hỏi', 'một nửa']);

    reply.send({ type: 'delta', delta: ' còn lại' }, { type: 'credit', outcome: 'spent' }, { type: 'done' });
    reply.end();
    await turn;
    const [, answer] = reload('gone').messages;
    assert.deepEqual([answer.text, answer.notice, answer.stopped, answer.credit], ['một nửa còn lại', undefined, undefined, 'spent']);
  });
});

test('an answer of another AI that the page left says nothing about credits', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const session = chatSession('gone-own');
    const turn = session.ask({ text: 'hỏi', attachments: [], provider: 'openai', openReply: reply.open });
    reply.requests[0].onSend?.();
    assert.ok(!('credit' in reload('gone-own').messages[1]));
    session.stop();
    await turn;
  });
});

test('a chat cleared in another tab does not come back while its last question is on the way', async () => {
  await withBrowser('', async () => {
    saveChat('cleared-meanwhile', [{ id: 'm1', role: 'user', text: 'cũ' }]);
    const reply = stubReply();
    const turn = chatSession('cleared-meanwhile').ask({ text: 'hỏi', attachments: [], openReply: reply.open });
    saveChat('cleared-meanwhile', []);
    reply.requests[0].onSend?.();
    keepChats();
    assert.deepEqual(texts('cleared-meanwhile'), []);
    reply.end(new ChatRefusal(refusal('AI_BUSY')));
    await turn;
    assert.deepEqual(texts('cleared-meanwhile'), []);
  });
});

test('a chat cleared in another tab stays cleared when the answer that ran here ends', async () => {
  await withBrowser('', async () => {
    for (const begunAnew of [[], [{ id: 'other', role: 'user' as const, text: 'mới' }]]) {
      const key = `cleared-${begunAnew.length}`;
      const reply = stubReply();
      const session = chatSession(key);
      const turn = session.ask({ text: 'hỏi', attachments: [], openReply: reply.open });
      saveChat(key, begunAnew);
      reply.send({ type: 'delta', delta: 'đáp' }, { type: 'done' });
      reply.end();
      await turn;
      assert.deepEqual(texts(key), begunAnew.map(({ text }) => text));
      assert.equal(session.getState().isRunning, false);
    }
  });
});

test('an answer is stored when its chat only made room, or had found none before', async () => {
  await withBrowser('', async ({ localStorage }) => {
    const run = async (key: string, meanwhile: () => void) => {
      const reply = stubReply();
      const turn = chatSession(key).ask({ text: 'hỏi', attachments: [], openReply: reply.open });
      meanwhile();
      reply.send({ type: 'delta', delta: 'đáp' }, { type: 'done' });
      reply.end();
      await turn;
      assert.deepEqual(texts(key), ['hỏi', 'đáp']);
    };
    await run('made-room', () => localStorage.clear());
    saveChat('found-none', []);
    localStorage.full = true;
    await run('found-none', () => (localStorage.full = false));
  });
});

test('a refused question goes from the chat that has another id by now', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const turn = chatSession('refused-old').ask({ text: 'hỏi', attachments: [], openReply: reply.open });
    moveDocumentScopedData('refused-old', 'refused-new');
    recordDocumentMoves([{ id: 'refused-old', to: 'refused-new', updatedAt: null }]);
    assert.deepEqual(texts('refused-new'), ['hỏi', '']);
    reply.end(new ChatRefusal(refusal('AI_BUSY')));
    await turn;
    assert.deepEqual(readScopeJson(getWorkspaceScope(), WORKSPACE_KEYS.aiChatHistory, {}), {});
    assert.equal(chatSession('refused-new').getState().draft, 'hỏi');
  });
});

test('a question that finds no room is still asked, and its refusal costs the stored chat nothing', async () => {
  await withBrowser('', async ({ localStorage }) => {
    saveChat('no-room', [{ id: 'm1', role: 'user', text: 'cũ' }]);
    const session = chatSession('no-room');
    const reply = stubReply();
    localStorage.full = true;
    const turn = session.ask({ text: 'hỏi', attachments: [], openReply: reply.open });
    localStorage.full = false;
    reply.end(new ChatRefusal(refusal('AI_BUSY')));
    await turn;
    assert.deepEqual([shown('no-room'), texts('no-room')], [['cũ'], ['cũ']]);
    // Another tab goes on with it.
    saveChat('no-room', [...loadChat('no-room'), { id: 'm2', role: 'user', text: 'thêm' }]);
    session.refresh();
    assert.deepEqual(shown('no-room'), ['cũ', 'thêm']);
  });
});

test('a question stopped or cleared before its refusal does not come back', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const session = chatSession('refused-late');
    const turn = session.ask({ text: 'hỏi', attachments: [], openReply: reply.open });
    session.stop();
    reply.end(new ChatRefusal(refusal('AI_BUSY')));
    await turn;
    assert.deepEqual([session.getState().draft, session.getState().refusal], ['', null]);
    assert.deepEqual(shown('refused-late'), ['hỏi', '']);
  });
});

test('an answer that failed says what the server did with the credit', async () => {
  await withBrowser('', async () => {
    const proposal = { id: 'p', kind: 'patch_content' as const, toolName: 'x', summary: 's', payload: {} };
    const cases: Array<[AiChatEvent[], string, string | undefined]> = [
      [[{ type: 'credit', outcome: 'returned' }, { type: 'error', code: 'AI_FAILED' }], 'failed', 'returned'],
      [[{ type: 'delta', delta: 'dở' }, { type: 'credit', outcome: 'spent' }, { type: 'error', code: 'AI_FAILED' }], 'cut', 'spent'],
      // Suggestions without a word are something that arrived, too.
      [[{ type: 'proposal', proposal }, { type: 'credit', outcome: 'spent' }, { type: 'error', code: 'AI_FAILED' }], 'cut', 'spent'],
    ];
    for (const [index, [events, notice, credit]] of cases.entries()) {
      const key = `credit-${index}`;
      const reply = stubReply();
      let asked = 0;
      const turn = chatSession(key).ask({
        text: 'hỏi', attachments: [], provider: 'ezcv', openReply: reply.open,
        findCredit: () => { asked += 1; return Promise.resolve('unknown'); },
      });
      reply.send(...events);
      reply.end();
      await turn;
      const message = loadChat(key)[1];
      assert.deepEqual([message.notice, message.credit, asked], [notice, credit, 0]);
    }
  });
});

test('after Stop the credit is looked up, and an open question is not kept as one', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const session = chatSession('stop-credit');
    let found: (outcome: 'spent') => void = () => {};
    let hadContent: boolean | undefined;
    const turn = session.ask({
      text: 'hỏi', attachments: [], provider: 'ezcv', openReply: reply.open,
      findCredit: (hasContent) => {
        hadContent = hasContent;
        return new Promise((resolve) => (found = resolve));
      },
    });
    reply.send({ type: 'delta', delta: 'một nửa' });
    await later();
    session.stop();
    await turn;
    assert.equal(hadContent, true);
    assert.equal(session.getState().messages[1].credit, 'checking');
    // Should the page be reloaded now, nobody is checking any more.
    assert.equal(loadChat('stop-credit')[1].credit, 'unknown');
    found('spent');
    await later();
    assert.equal(session.getState().messages[1].credit, 'spent');
    assert.equal(loadChat('stop-credit')[1].credit, 'spent');
  });
});

test('a chat cleared in another tab stays cleared when the word on the credit comes', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const session = chatSession('credit-late');
    let found: (outcome: 'returned') => void = () => {};
    const turn = session.ask({
      text: 'hỏi', attachments: [], provider: 'ezcv', openReply: reply.open,
      findCredit: () => new Promise((resolve) => (found = resolve)),
    });
    session.stop();
    await turn;
    saveChat('credit-late', []);
    found('returned');
    await later();
    assert.deepEqual(texts('credit-late'), []);
    assert.deepEqual(shown('credit-late'), []);
  });
});

test('a chat brought back by Undo does not check its credit for ever', async () => {
  await withBrowser('', async () => {
    for (const isFoundFirst of [true, false]) {
      const key = `undo-credit-${isFoundFirst}`;
      const reply = stubReply();
      const session = chatSession(key);
      let found: (outcome: 'returned') => void = () => {};
      const turn = session.ask({
        text: 'hỏi', attachments: [], provider: 'ezcv', openReply: reply.open,
        findCredit: () => new Promise((resolve) => (found = resolve)),
      });
      const restore = session.clear();
      await turn;
      if (isFoundFirst) found('returned');
      await later();
      restore();
      assert.equal(session.getState().messages[1].credit, isFoundFirst ? 'returned' : 'checking');
      found('returned');
      await later();
      assert.equal(session.getState().messages[1].credit, 'returned');
      assert.equal(loadChat(key)[1].credit, 'returned');
    }
  });
});

test('a first question that is refused leaves no trace of the CV in the browser', async () => {
  await withBrowser('', async () => {
    const reply = stubReply();
    const turn = chatSession('refused-first').ask({ text: 'hỏi', attachments: [], openReply: reply.open });
    reply.end(new ChatRefusal(refusal('CREDITS_EXHAUSTED')));
    await turn;
    assert.equal(chatSession('refused-first').getState().draft, 'hỏi');
    const chats = readScopeJson(getWorkspaceScope(), WORKSPACE_KEYS.aiChatHistory, {});
    assert.ok(!('refused-first' in chats));
  });
});

test('an AI without credits says nothing about them, and a complete answer looks nothing up', async () => {
  await withBrowser('', async () => {
    const stopped = stubReply();
    const session = chatSession('no-credit');
    const turn = session.ask({ text: 'hỏi', attachments: [], provider: 'openai', openReply: stopped.open, findCredit: () => undefined });
    session.stop();
    await turn;
    assert.ok(!('credit' in session.getState().messages[1]));

    const done = stubReply();
    let asked = 0;
    const next = session.ask({
      text: 'hỏi', attachments: [], provider: 'ezcv', openReply: done.open,
      findCredit: () => { asked += 1; return undefined; },
    });
    done.send({ type: 'delta', delta: 'đáp' }, { type: 'credit', outcome: 'spent' }, { type: 'done' });
    done.end();
    await next;
    assert.equal(asked, 0);
  });
});

test('a shortened question is mentioned once per chat, a cut answer every time', async () => {
  await withBrowser('', async () => {
    const session = chatSession('notices');
    for (let turnNumber = 0; turnNumber < 2; turnNumber += 1) {
      const reply = stubReply();
      const turn = session.ask({ text: 'hỏi', attachments: [], provider: 'ezcv', openReply: reply.open });
      reply.send(
        { type: 'delta', delta: 'đáp' },
        { type: 'notice', code: 'INPUT_SHORTENED' },
        { type: 'notice', code: 'ANSWER_CUT' },
        { type: 'done' },
      );
      reply.end();
      await turn;
    }
    const notices = loadChat('notices').filter((m) => m.role === 'assistant').map((m) => m.notices);
    assert.deepEqual(notices, [['INPUT_SHORTENED', 'ANSWER_CUT'], ['ANSWER_CUT']]);
  });
});
