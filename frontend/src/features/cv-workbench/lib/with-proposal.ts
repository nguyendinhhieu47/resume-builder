import type { ChatProposal } from './ai-proposal.ts';
import type { ChatMessage } from './chat-history-store.ts';

/** The chat with one proposal changed; the same chat when it is not in there. */
export function withProposal(
  messages: ChatMessage[], messageId: string, proposalId: string, patch: Partial<ChatProposal>,
): ChatMessage[] {
  const isIt = (m: ChatMessage) => m.id === messageId && m.proposals?.some((p) => p.id === proposalId);
  if (!messages.some(isIt)) return messages;
  return messages.map((m) => (isIt(m)
    ? { ...m, proposals: m.proposals?.map((p) => (p.id === proposalId ? { ...p, ...patch } : p)) }
    : m));
}
