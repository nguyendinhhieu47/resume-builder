/**
 * @file chat-history-store.ts
 * @description The AI chat of each CV, kept in this browser. The id is looked up at every access:
 * a guest's first message starts the import that changes it, and the reply can arrive when the
 * panel that knew the new id is already closed.
 */

import type { AiChatMessage, AiProvider } from '@/contracts/ai.contract';
import { resolveMigratedDocumentId } from '../../../lib/workspace/document-moves.ts';
import { readScopedJson, WORKSPACE_KEYS, writeScopedJson } from '../../../lib/workspace/storage.ts';
import type { ChatProposal } from './ai-proposal.ts';
import type { ChatNotice } from './chat-stream.ts';

export const MAX_CHAT_MESSAGES = 40;

export interface ChatMessage extends AiChatMessage {
  proposals?: ChatProposal[];
  notice?: ChatNotice;
  /** The provider that was asked, when the built-in rules answered in its place. */
  insteadOf?: AiProvider;
}

type ChatMap = Record<string, ChatMessage[]>;
const readMap = () => readScopedJson<ChatMap>(WORKSPACE_KEYS.aiChatHistory, {});

export function loadChat(docKey: string): ChatMessage[] {
  const chat = readMap()[resolveMigratedDocumentId(docKey)];
  return Array.isArray(chat) ? chat : [];
}

/** Returns false when the browser could not store it. */
export function saveChat(docKey: string, messages: ChatMessage[]): boolean {
  return writeScopedJson(WORKSPACE_KEYS.aiChatHistory, {
    ...readMap(),
    [resolveMigratedDocumentId(docKey)]: messages.slice(-MAX_CHAT_MESSAGES),
  });
}

export function removeChat(docKey: string): void {
  const { [docKey]: _removed, ...rest } = readMap();
  void _removed;
  writeScopedJson(WORKSPACE_KEYS.aiChatHistory, rest);
}
