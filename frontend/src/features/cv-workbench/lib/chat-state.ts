/**
 * @file chat-state.ts
 * @description What the panel shows of a chat, and what a question to the AI is made of.
 */

import type { AiChatAttachment, AiChatEvent, AiProvider } from '@/contracts/ai.contract';
import type { AiFailure, CreditOutcome } from '@/features/ai-credits';
import type { ChatMessage } from './chat-history-store.ts';

export interface ChatState {
  messages: ChatMessage[];
  isRunning: boolean;
  /** The tool the AI is using right now. */
  tool: string | null;
  /** The reply that came in last while the page was open; screen readers hear it once. */
  settledId: string | null;
  /** Proposals being carried out, as `messageId/proposalId`. */
  applying: readonly string[];
  /** What is typed and attached but not sent. */
  draft: string;
  attachments: AiChatAttachment[];
  /** Names of files that were attached before the page was loaded again; only their names are kept. */
  lostFiles: readonly string[];
  /** Why the last question came back to the composer. */
  refusal: AiFailure | null;
}

export interface ReplyRequest {
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal: AbortSignal;
  /** Called when the question is about to be sent, with the AI chosen. */
  onSend?: () => void;
}

export interface Question {
  text: string;
  attachments: AiChatAttachment[];
  /** Read while the reply comes in: which AI it is may be settled only when the question is sent. */
  readonly provider?: AiProvider;
  openReply: (request: ReplyRequest) => AsyncIterable<AiChatEvent>;
  /** Looks up what became of the credit when the reply ended without saying so; undefined without credits. */
  findCredit?: (hasContent: boolean) => Promise<CreditOutcome> | undefined;
}

export const EMPTY_CHAT: ChatState = {
  messages: [], isRunning: false, tool: null, settledId: null, applying: [], draft: '', attachments: [],
  lostFiles: [], refusal: null,
};
