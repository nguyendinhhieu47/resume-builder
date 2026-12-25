/**
 * @file chat-history-store.ts
 * @description The AI chat of each CV, kept in this browser. The id is looked up at every access:
 * a guest's first message starts the import that changes it, and the reply can arrive when the
 * panel that knew the new id is already closed. `scope` is the part of the browser's data of
 * whoever opened the CV.
 */

import type { AiChatMessage, AiProvider } from '@/contracts/ai.contract';
import type { CreditOutcome } from '@/features/ai-credits';
import { resolveMigratedDocumentId } from '../../../lib/workspace/document-moves.ts';
import { readScopeJson, removeScopeKey, writeScopeRaw } from '../../../lib/workspace/scope-storage.ts';
import { holdsOriginal } from '../../../lib/workspace/spare-room.ts';
import { getWorkspaceScope, WORKSPACE_KEYS, type WorkspaceScope } from '../../../lib/workspace/storage.ts';
import type { ChatProposal } from './ai-proposal.ts';
import type { ChatNotice } from './chat-stream.ts';

export const MAX_CHAT_MESSAGES = 40;
/** What is left of that when the browser has no room for more. */
const FEW_MESSAGES = 12;

export interface ChatMessage extends AiChatMessage {
  proposals?: ChatProposal[];
  notice?: ChatNotice;
  /** The provider that was asked, when the built-in rules answered in its place. */
  insteadOf?: AiProvider;
  /** What became of the credit it took, as far as is known. */
  credit?: CreditOutcome;
  /** What the server had to leave out. */
  notices?: AnswerNotice[];
  /** It quotes a sentence that the built-in rules wrote from a model. */
  isModelText?: boolean;
}

export type AnswerNotice = 'ANSWER_CUT' | 'INPUT_SHORTENED';

type ChatMap = Record<string, ChatMessage[]>;
const readMap = (scope: WorkspaceScope) => readScopeJson<ChatMap>(scope, WORKSPACE_KEYS.aiChatHistory, {});

export function loadChat(docKey: string, scope = getWorkspaceScope()): ChatMessage[] {
  const chat = readMap(scope)[resolveMigratedDocumentId(docKey)];
  if (!Array.isArray(chat)) return [];
  // Whoever was checking left with the page.
  return chat.map((message) => (message.credit === 'checking' ? { ...message, credit: 'unknown' } : message));
}

/** Whether anything is written down for the CV, also that its chat was cleared. */
export const hasChat = (docKey: string, scope: WorkspaceScope): boolean =>
  resolveMigratedDocumentId(docKey) in readMap(scope);

/** As if there had never been a chat. For other tabs that is not the same as an empty one. */
export function forgetChat(docKey: string, scope: WorkspaceScope): void {
  const { [resolveMigratedDocumentId(docKey)]: _gone, ...others } = readMap(scope);
  void _gone;
  if (Object.keys(others).length === 0) removeScopeKey(scope, WORKSPACE_KEYS.aiChatHistory);
  else writeScopeRaw(scope, WORKSPACE_KEYS.aiChatHistory, JSON.stringify(others));
}

/**
 * Another tab emptied the chat that has `messages` here, and may have begun anew. A chat that only
 * made room (see spare-room.ts) is gone from the storage or still has some of them.
 */
export function wasCleared(docKey: string, scope: WorkspaceScope, messages: ChatMessage[]): boolean {
  const chat = readMap(scope)[resolveMigratedDocumentId(docKey)];
  return Array.isArray(chat) && !chat.some(({ id }) => messages.some((m) => m.id === id));
}

/** The last messages, and of the older ones those that are still needed. */
const kept = (messages: ChatMessage[], limit: number) =>
  messages.filter((message, i) => i >= messages.length - limit || holdsOriginal(message));

/**
 * Returns false when the browser could not store it. `movedFrom` is the CV's key until now: what
 * is stored there gives way in the same step, or stays when that fails.
 */
export function saveChat(
  docKey: string,
  messages: ChatMessage[],
  scope = getWorkspaceScope(),
  movedFrom?: string | null
): boolean {
  const key = resolveMigratedDocumentId(docKey);
  const chats = readMap(scope);
  if (movedFrom) delete chats[movedFrom];
  return [MAX_CHAT_MESSAGES, FEW_MESSAGES].some((limit) =>
    writeScopeRaw(scope, WORKSPACE_KEYS.aiChatHistory, JSON.stringify({ ...chats, [key]: kept(messages, limit) })));
}
