/**
 * @file chat-history-store.ts
 * @description The AI chat of each CV, kept in this browser. The id is looked up at every access:
 * a guest's first message starts the import that changes it, and the reply can arrive when the
 * panel that knew the new id is already closed.
 */

import type { AiChatMessage } from '@/contracts/ai.contract';
import { resolveMigratedDocumentId } from '../../../lib/workspace/document-moves.ts';
import { readScopeJson, writeScopeRaw } from '../../../lib/workspace/scope-storage.ts';
import { getWorkspaceScope, WORKSPACE_KEYS, type WorkspaceScope } from '../../../lib/workspace/storage.ts';

export const MAX_CHAT_MESSAGES = 40;

type ChatMap = Record<string, AiChatMessage[]>;
const readMap = (scope: WorkspaceScope) => readScopeJson<ChatMap>(scope, WORKSPACE_KEYS.aiChatHistory, {});

/** `scope` is the part of the browser's data of whoever opened the CV. */
export function loadChat(docKey: string, scope = getWorkspaceScope()): AiChatMessage[] {
  const chat = readMap(scope)[resolveMigratedDocumentId(docKey)];
  return Array.isArray(chat) ? chat : [];
}

export function saveChat(docKey: string, messages: AiChatMessage[], scope = getWorkspaceScope()): void {
  const chats: ChatMap = {
    ...readMap(scope),
    [resolveMigratedDocumentId(docKey)]: messages.slice(-MAX_CHAT_MESSAGES),
  };
  writeScopeRaw(scope, WORKSPACE_KEYS.aiChatHistory, JSON.stringify(chats));
}
