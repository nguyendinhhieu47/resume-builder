/** What a question and its reply are, on the page and in the storage. */

import type { AiChatAttachment, AiProvider } from '@/contracts/ai.contract';
import type { ChatMessage } from './chat-history-store.ts';
import type { ReplyRequest } from './chat-state.ts';
import type { ChatNotice } from './chat-stream.ts';

/** How many messages a question takes along. */
const HISTORY_LENGTH = 12;

/** What a credit is spent on. */
export const hasContent = ({ text, proposals }: ChatMessage): boolean => text !== '' || Boolean(proposals?.length);

/** Files are named in the chat; their text went with the question and would fill the storage. */
export const nameOnly = ({ id, name, size }: AiChatAttachment): AiChatAttachment => ({ id, name, size });

export const historyOf = (messages: ChatMessage[]): ReplyRequest['history'] =>
  messages
    .filter(({ text }, i) => text !== '' || i === messages.length - 1)
    .slice(-HISTORY_LENGTH)
    .map(({ role, text }) => ({ role, content: text }));

/** A running reply as a page finds it that is loaded again: nobody asks about its credit any more. */
export function cutOff(reply: ChatMessage, provider?: AiProvider): ChatMessage {
  const cut: ChatMessage = { ...reply, notice: 'cut', stopped: true };
  return provider === 'ezcv' && !reply.credit ? { ...cut, credit: 'unknown' } : cut;
}

/** Only the person's own AI has settings of theirs to look at. */
export function noticeOfError(reply: ChatMessage | undefined, provider?: AiProvider): ChatNotice {
  if (reply && hasContent(reply)) return 'cut';
  return provider && provider !== 'builtin' && provider !== 'ezcv' ? 'provider' : 'failed';
}
