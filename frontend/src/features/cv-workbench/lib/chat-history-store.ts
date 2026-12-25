/**
 * @file chat-history-store.ts
 * @description The AI chat of each CV, kept in this browser. The id is looked up at every access:
 * a guest's first message starts the import that changes it, and the reply can arrive when the
 * panel that knew the new id is already closed.
 */

import type { AiChatMessage, AiProvider } from '@/contracts/ai.contract';
import type { CreditOutcome } from '@/features/ai-credits';
import { resolveMigratedDocumentId } from '../../../lib/workspace/document-moves.ts';
import { readScopedJson, WORKSPACE_KEYS, writeScopedJson } from '../../../lib/workspace/storage.ts';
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
}

export type AnswerNotice = 'ANSWER_CUT' | 'INPUT_SHORTENED';

type ChatMap = Record<string, ChatMessage[]>;
const readMap = () => readScopedJson<ChatMap>(WORKSPACE_KEYS.aiChatHistory, {});

export function loadChat(docKey: string): ChatMessage[] {
  const chat = readMap()[resolveMigratedDocumentId(docKey)];
  if (!Array.isArray(chat)) return [];
  // Whoever was checking left with the page.
  return chat.map((message) => (message.credit === 'checking' ? { ...message, credit: 'unknown' } : message));
}

/** A proposal's record can hold the only copy of what the CV said before; a dismissed one is done with. */
const holdsOriginal = ({ proposals }: ChatMessage) =>
  proposals?.some(({ status, undos }) => undos?.some(({ isUndone }) => !isUndone || status !== 'rejected'));

/** The last messages, and of the older ones those that are still needed. */
const kept = (messages: ChatMessage[], limit: number) =>
  messages.filter((message, i) => i >= messages.length - limit || holdsOriginal(message));

/** Returns false when the browser could not store it. */
export function saveChat(docKey: string, messages: ChatMessage[]): boolean {
  const key = resolveMigratedDocumentId(docKey);
  const chats = readMap();
  return [MAX_CHAT_MESSAGES, FEW_MESSAGES].some((limit) =>
    writeScopedJson(WORKSPACE_KEYS.aiChatHistory, { ...chats, [key]: kept(messages, limit) }));
}

export function removeChat(docKey: string): void {
  const { [docKey]: _removed, ...rest } = readMap();
  void _removed;
  writeScopedJson(WORKSPACE_KEYS.aiChatHistory, rest);
}
