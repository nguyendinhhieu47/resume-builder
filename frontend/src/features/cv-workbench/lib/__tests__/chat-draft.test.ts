/** What is typed but not sent: a question that came back survives a reload, and follows its CV. */

import assert from 'node:assert/strict';
import test from 'node:test';

import type { AiFailure } from '@/features/ai-credits';
import type { AiChatAttachment, AiChatEvent } from '../../../../contracts/ai.contract.ts';
import { withBrowser } from '../../../../lib/workspace/__tests__/browser-env.ts';
import { recordDocumentMoves } from '../../../../lib/workspace/document-moves.ts';
import { readScopeJson } from '../../../../lib/workspace/scope-storage.ts';
import {
  clearAllWorkspaceClientData, documentScopedKey, getWorkspaceScope, moveDocumentScopedData, WORKSPACE_KEYS,
} from '../../../../lib/workspace/storage.ts';
import { createWorkOwner } from '../../../../lib/workspace/work-owner.ts';
import { chatSession, ChatSession, followChatId, keepChats } from '../chat-session.ts';
import { loadChat, saveChat } from '../chat-history-store.ts';
import { ChatRefusal } from '../chat-stream.ts';

const refusal: AiFailure = { code: 'CREDITS_EXHAUSTED', provider: 'ezcv', resumesAt: null, credit: 'none', seen: null };
const file = { id: 'f1', name: 'jd.txt', size: 3, content: 'abc' };

const refuse = (session: ChatSession, text: string, attachments: AiChatAttachment[] = [], later?: Promise<'returned'>) =>
  session.ask({
    text,
    attachments,
    openReply: async function* () {
      throw new ChatRefusal(refusal, later);
    },
  });
const answer = (session: ChatSession, text: string) =>
  session.ask({
    text,
    attachments: [],
    openReply: async function* (): AsyncGenerator<AiChatEvent> {
      yield { type: 'delta', delta: 'đáp' };
      yield { type: 'done' };
    },
  });
const open = (key: string) => chatSession(key, createWorkOwner());
/** The page is loaded again: what was in memory is gone. */
const reload = (key: string) => new ChatSession(key, createWorkOwner());
const stored = (key: string) =>
  readScopeJson<unknown>(getWorkspaceScope(), documentScopedKey(WORKSPACE_KEYS.chatQuestion, key), null);

test('a refused question is still there after a reload, as it was edited since', async () => {
  await withBrowser('', async () => {
    const session = open('back');
    await refuse(session, 'viết lại giúp mình');
    assert.equal(reload('back').getState().draft, 'viết lại giúp mình');
    session.update({ draft: 'viết lại giúp mình nhé' });
    const next = reload('back');
    assert.equal(next.getState().draft, 'viết lại giúp mình nhé');
    // Also when the second page is where it is refused, changed or emptied.
    next.update({ draft: 'ngắn hơn' });
    assert.equal(reload('back').getState().draft, 'ngắn hơn');
    next.update({ draft: '' });
    assert.equal(stored('back'), null);
    assert.equal(reload('back').getState().draft, '');
  });
});

test('text that was never sent is still there after a reload, once typing pauses or the page is left', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await withBrowser('', async () => {
    const session = open('typed');
    session.update({ draft: 'đang' });
    session.update({ draft: 'đang gõ', attachments: [file] });
    assert.equal(stored('typed'), null);
    t.mock.timers.tick(500);
    const next = reload('typed').getState();
    assert.deepEqual([next.draft, next.lostFiles], ['đang gõ', ['jd.txt']]);
    // Off to the bank's app at once.
    session.update({ draft: 'đang gõ dở' });
    keepChats();
    assert.equal(reload('typed').getState().draft, 'đang gõ dở');
    // Emptied or sent it goes at once, and no late write brings it back.
    session.update({ draft: 'đang gõ dở dang' });
    session.update({ draft: '', attachments: [] });
    assert.equal(stored('typed'), null);
    t.mock.timers.tick(500);
    assert.equal(stored('typed'), null);
  });
});

test('typed text takes no room from the chats when the browser is full; a returned question may', async () => {
  await withBrowser('', async ({ localStorage }) => {
    saveChat('other', [{ id: 'm1', role: 'user', text: 'của CV khác' }]);
    const { setItem } = localStorage;
    localStorage.setItem = (key, value) => {
      const isFull = key.includes(WORKSPACE_KEYS.chatQuestion) && loadChat('other').length > 0;
      if (isFull) throw new DOMException('full', 'QuotaExceededError');
      setItem.call(localStorage, key, value);
    };
    const session = open('full');
    session.update({ draft: 'đang gõ' });
    keepChats();
    assert.deepEqual([stored('full'), loadChat('other').length], [null, 1]);
    session.update({ draft: '' });
    await refuse(session, 'hỏi');
    assert.equal(reload('full').getState().draft, 'hỏi');
  });
});

test('typed text that is read again is still not a returned question', async () => {
  await withBrowser('', async ({ localStorage }) => {
    open('again').update({ draft: 'đang gõ' });
    keepChats();
    const next = reload('again');
    saveChat('other', [{ id: 'm1', role: 'user', text: 'của CV khác' }]);
    localStorage.full = true;
    next.update({ draft: 'đang gõ tiếp' });
    next.keep();
    localStorage.full = false;
    assert.equal(loadChat('other').length, 1);
    assert.equal(reload('again').getState().draft, 'đang gõ');
  });
});

test('once sent it is not kept', async () => {
  await withBrowser('', async () => {
    const session = open('sent');
    await refuse(session, 'hỏi');
    assert.notEqual(stored('sent'), null);
    // As the composer sends: emptied first.
    session.update({ draft: '', attachments: [] });
    await answer(session, 'hỏi');
    assert.equal(stored('sent'), null);
  });
});

test('a question sent while the browser is full stays stored as a draft until the chat has it', async () => {
  await withBrowser('', async ({ localStorage }) => {
    const session = open('sent-full');
    session.update({ draft: 'hỏi', attachments: [file] });
    keepChats();
    localStorage.full = true;
    let end = () => {};
    const sent = session.sendDraft((text, attachments) =>
      session.ask({
        text,
        attachments,
        openReply: async function* (): AsyncGenerator<AiChatEvent> {
          await new Promise<void>((resolve) => (end = resolve));
          yield { type: 'delta', delta: 'đáp' };
          yield { type: 'done' };
        },
      }));
    assert.deepEqual([session.getState().draft, session.getState().attachments], ['', []]);
    assert.deepEqual(loadChat('sent-full'), []);
    const now = reload('sent-full').getState();
    assert.deepEqual([now.draft, now.lostFiles], ['hỏi', ['jd.txt']]);
    // What is typed next does not take its place.
    localStorage.full = false;
    session.update({ draft: 'câu sau' });
    session.update({ draft: '' });
    assert.equal(reload('sent-full').getState().draft, 'hỏi');
    session.update({ draft: 'câu sau' });
    end();
    await sent;
    keepChats();
    assert.deepEqual(loadChat('sent-full').map((m) => m.text), ['hỏi', 'đáp']);
    assert.equal(reload('sent-full').getState().draft, 'câu sau');
  });
});

test('sent from the composer it is stored once, and comes back when it was not sent or is refused', async () => {
  await withBrowser('', async ({ localStorage }) => {
    const session = open('sent-once');
    session.update({ draft: 'hỏi' });
    keepChats();
    const sent = session.sendDraft((text) => answer(session, text));
    assert.deepEqual([stored('sent-once'), loadChat('sent-once').length], [null, 2]);
    await sent;
    session.update({ draft: 'hỏi nữa', attachments: [file] });
    await session.sendDraft(() => Promise.resolve(false));
    keepChats();
    const back = reload('sent-once').getState();
    assert.deepEqual([session.getState().attachments, back.draft, back.lostFiles], [[file], 'hỏi nữa', ['jd.txt']]);
    localStorage.full = true;
    const refused = session.sendDraft((text, attachments) => refuse(session, text, attachments));
    localStorage.full = false;
    await refused;
    assert.equal(session.getState().draft, 'hỏi nữa');
    assert.equal(reload('sent-once').getState().draft, 'hỏi nữa');
  });
});

test('files cannot be stored: after a reload their names say what to attach again', async () => {
  await withBrowser('', async () => {
    await refuse(open('files-back'), '', [file]);
    assert.doesNotMatch(JSON.stringify(stored('files-back')), /abc/);
    const session = reload('files-back');
    assert.deepEqual([session.getState().attachments, session.getState().lostFiles], [[], ['jd.txt']]);
    // A second reload does not forget them.
    session.update({ draft: 'theo tệp này' });
    assert.deepEqual(reload('files-back').getState().lostFiles, ['jd.txt']);
    // Another question does not need them.
    await answer(session, 'việc khác');
    assert.deepEqual(reload('files-back').getState().lostFiles, ['jd.txt']);
    session.update({ attachments: [file] });
    assert.deepEqual(session.getState().lostFiles, []);

    const other = reload('files-back');
    other.update({ draft: '', attachments: [] });
    await answer(other, 'theo tệp này');
    assert.deepEqual([other.getState().lostFiles, stored('files-back')], [[], null]);

    await refuse(open('files-only'), '', [file]);
    const closed = reload('files-only');
    closed.update({ lostFiles: [] });
    assert.equal(stored('files-only'), null);
  });
});

test('it is cleared with the workspace', async () => {
  await withBrowser('', async ({ localStorage }) => {
    const session = open('wiped');
    await refuse(session, 'riêng tư');
    const other = open('wiped-too');
    other.update({ draft: 'riêng tư' });
    clearAllWorkspaceClientData();
    session.update({ draft: 'riêng tư' });
    keepChats();
    other.keep();
    const disk = Array.from({ length: localStorage.length }, (_, i) => localStorage.getItem(localStorage.key(i) ?? ''));
    assert.doesNotMatch(disk.join('\n'), /riêng tư/);
    assert.equal(open('wiped').getState().draft, '');
  });
});

test('it follows a CV that gets another id', async () => {
  await withBrowser('', async () => {
    await refuse(open('draft-old'), 'hỏi', [file]);
    moveDocumentScopedData('draft-old', 'draft-new');
    recordDocumentMoves([{ id: 'draft-old', to: 'draft-new', updatedAt: null }]);
    assert.equal(reload('draft-new').getState().draft, 'hỏi');
    assert.equal(stored('draft-old'), null);
  });
});

test('a CV without messages takes what is typed, attached and refused to its first id', async () => {
  await withBrowser('', async () => {
    const owner = createWorkOwner();
    open('unsaved').update({ draft: 'đang gõ', attachments: [file] });
    followChatId('unsaved', 'first-id', owner);
    const { draft, attachments } = open('first-id').getState();
    assert.deepEqual([draft, attachments], ['đang gõ', [file]]);
    assert.equal(open('unsaved').getState().draft, '');
    assert.equal(reload('first-id').getState().draft, 'đang gõ');

    await refuse(open('unsaved'), 'hỏi');
    followChatId('unsaved', 'second-id', owner);
    assert.deepEqual([open('second-id').getState().draft, open('second-id').getState().refusal], ['hỏi', refusal]);
    assert.equal(stored('unsaved'), null);
    assert.equal(reload('second-id').getState().draft, 'hỏi');
  });
});

test('a refusal says later what became of the credit, unless something else was asked', async () => {
  await withBrowser('', async () => {
    const session = open('refused-credit');
    await refuse(session, 'hỏi', [], Promise.resolve('returned'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(session.getState().refusal?.credit, 'returned');

    let found: (credit: 'returned') => void = () => {};
    await refuse(session, 'hỏi', [], new Promise((resolve) => (found = resolve)));
    await answer(session, 'khác');
    found('returned');
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(session.getState().refusal, null);
  });
});
