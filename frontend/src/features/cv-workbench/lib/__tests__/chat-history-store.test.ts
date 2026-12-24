import assert from 'node:assert/strict';
import test from 'node:test';
import type { AiChatMessage } from '../../../../contracts/ai.contract.ts';
import { recordDocumentMoves } from '../../../../lib/workspace/document-moves.ts';
import { moveDocumentScopedData } from '../../../../lib/workspace/storage.ts';
import { withBrowser } from '../../../../lib/workspace/__tests__/browser-env.ts';
import { loadChat, MAX_CHAT_MESSAGES, saveChat } from '../chat-history-store.ts';

const msg = (id: string) => ({ id, role: 'user', text: id, createdAt: '' }) as AiChatMessage;

test('a reply that arrives after the import is stored under the new id, also once the panel is gone', async () => {
  await withBrowser('', () => {
    saveChat('chat-old', [msg('m1')]);
    moveDocumentScopedData('chat-old', 'chat-new');
    recordDocumentMoves([{ id: 'chat-old', to: 'chat-new', updatedAt: null }]);
    saveChat('chat-old', [msg('m1'), msg('reply')]);
    assert.deepEqual(loadChat('chat-new').map((m) => m.id), ['m1', 'reply']);
    assert.deepEqual(loadChat('chat-old').map((m) => m.id), ['m1', 'reply']);
  });
});

test('each CV keeps its own, limited chat', async () => {
  await withBrowser('', () => {
    saveChat('a', Array.from({ length: MAX_CHAT_MESSAGES + 5 }, (_, i) => msg(`${i}`)));
    saveChat('b', [msg('b1')]);
    assert.equal(loadChat('a').length, MAX_CHAT_MESSAGES);
    assert.equal(loadChat('a')[0].id, '5');
    assert.deepEqual(loadChat('c'), []);
  });
});
