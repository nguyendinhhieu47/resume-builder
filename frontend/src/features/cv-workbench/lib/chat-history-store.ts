/**
 * @file chat-history-store.ts
 * @description The AI chat of each CV, kept in this browser. The id is looked up at every access:
 * a guest's first message starts the import that changes it, and the reply can arrive when the
 * panel that knew the new id is already closed.
 */

import type { AiChatMessage } from '@/contracts/ai.contract';
import { resolveMigratedDocumentId } from '../../../lib/workspace/document-moves.ts';
import { readScopedJson, WORKSPACE_KEYS, writeScopedJson } from '../../../lib/workspace/storage.ts';

export const MAX_CHAT_MESSAGES = 40;

type ChatMap = Record<string, AiChatMessage[]>;
const readMap = () => readScopedJson<ChatMap>(WORKSPACE_KEYS.aiChatHistory, {});

export function loadChat(docKey: string): AiChatMessage[] {
  const chat = readMap()[resolveMigratedDocumentId(docKey)];
  return Array.isArray(chat) ? chat : [];
}

export function saveChat(docKey: string, messages: AiChatMessage[]): void {
  writeScopedJson(WORKSPACE_KEYS.aiChatHistory, {
    ...readMap(),
    [resolveMigratedDocumentId(docKey)]: messages.slice(-MAX_CHAT_MESSAGES),
  });
}
