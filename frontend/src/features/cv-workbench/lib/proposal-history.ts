/**
 * @file proposal-history.ts
 * @description The proposals of a chat as one history: several can be applied on top of each other
 * and taken back in any order, and none may lead back to a text of the AI that was taken back.
 */

import type { CvDetail } from '../../../contracts/cv.contract.ts';
import { cvAfterProposal, leftBy, proposalView, type ChatProposal, type ProposalView } from './ai-proposal.ts';
import type { ChatMessage } from './chat-history-store.ts';
import { undoProposal, undoRecord, type ProposalUndo } from './proposal-undo.ts';
import { withProposal } from './with-proposal.ts';

/** A proposal's id is unique only within its message. */
export const findProposal = (messages: readonly ChatMessage[], messageId: string, proposalId: string): ChatProposal | undefined =>
  messages.find((m) => m.id === messageId)?.proposals?.find((p) => p.id === proposalId);

let known: ProposalUndo[] = [];

/** The records of a chat. The same array while they are the same, so that a reply coming in does not redraw every card. */
export function undosIn(messages: readonly ChatMessage[]): readonly ProposalUndo[] {
  const undos = messages.flatMap((m) => (m.proposals ?? []).flatMap((p) => p.undos ?? []));
  if (undos.length !== known.length || undos.some((record, i) => record !== known[i])) known = undos;
  return known;
}

/** Applies a proposal that changes the CV; null when it cannot be applied. */
export function applyInChat(messages: ChatMessage[], messageId: string, proposalId: string, cv: CvDetail): { cv: CvDetail; messages: ChatMessage[] } | null {
  const proposal = findProposal(messages, messageId, proposalId);
  const next = proposal ? cvAfterProposal(cv, proposal) : null;
  if (!next) return null;
  const orders = undosIn(messages).map(({ order }) => order);
  const undos = [...(proposal?.undos ?? []), undoRecord(cv, next, Math.max(0, ...orders) + 1)];
  return { cv: next, messages: withProposal(messages, messageId, proposalId, { status: 'applied', undos }) };
}

export interface UndoneInChat {
  messages: ChatMessage[];
  /** Takes the proposal out of a CV. */
  takeBack: (cv: CvDetail) => CvDetail;
  /** The card afterwards: `originals` and `reworked` are what did not go back. */
  view: ProposalView;
}

/** Takes back an applied proposal, or the decision to skip one. */
export function undoInChat(messages: ChatMessage[], messageId: string, proposalId: string, cv: CvDetail): UndoneInChat | null {
  const proposal = findProposal(messages, messageId, proposalId);
  if (!proposal) return null;
  const records = proposalView(proposal, cv).canUndo ? (proposal.undos ?? []).filter(({ isUndone }) => !isUndone).reverse() : [];
  const takeBack = (now: CvDetail) => records.reduce(undoProposal, now);
  // Later proposals started from a CV that had this one in it. Without it in their records as
  // well, undoing them does not bring it back.
  const without = (record: ProposalUndo): ProposalUndo => {
    const below = records.filter(({ order }) => order < record.order);
    return { ...record, before: below.reduce(undoProposal, record.before), after: below.reduce(undoProposal, record.after) };
  };
  const chat = messages.map((m) => (m.proposals
    ? { ...m, proposals: m.proposals.map((p) => (p.undos && p !== proposal ? { ...p, undos: p.undos.map(without) } : p)) }
    : m));

  const after = takeBack(cv);
  const undone = proposal.undos?.map((record) => (records.includes(record) ? { ...record, isUndone: true } : record));
  // A line of this proposal that the person changed can also wait below a later proposal.
  const below = undosIn(chat).filter((record) => !proposal.undos?.includes(record))
    .map(({ before }): CvDetail => ({ ...after, content: { ...after.content, ...before.content } as CvDetail['content'] }));
  const hasLeft = (record: ProposalUndo) => {
    const left = leftBy(record, after);
    return !record.isUndone || left.originals.length + left.reworked.length > 0 || below.some((then) => leftBy(record, then).reworked.length > 0);
  };
  const patch = { status: 'pending' as const, undos: undone?.filter(hasLeft) };
  const result = withProposal(chat, messageId, proposalId, patch);
  return { takeBack, messages: result, view: proposalView({ ...proposal, ...patch }, after, undosIn(result)) };
}
