/**
 * @file proposal-history.ts
 * @description The proposals of a chat as one history: several can be applied on top of each other
 * and taken back in any order, and none may lead back to a text of the AI that was taken back.
 */

import type { CvDetail } from '../../../contracts/cv.contract.ts';
import { cvAfterProposal, proposalView, type ChatProposal, type ProposalView } from './ai-proposal.ts';
import type { ChatMessage } from './chat-history-store.ts';
import { undoBelow, undoProposal, undoRecord, withoutUndone, type ProposalUndo, type Undone } from './proposal-undo.ts';
import { withProposal } from './with-proposal.ts';

interface Applied {
  messageId: string;
  proposal: ChatProposal;
  undo: ProposalUndo;
}

/** The applied proposals that can be taken back, in the order they were applied. */
function appliedIn(messages: readonly ChatMessage[]): Applied[] {
  return messages
    .flatMap(({ id, proposals }) => (proposals ?? []).flatMap((proposal) =>
      proposal.status === 'applied' && proposal.undo ? [{ messageId: id, proposal, undo: proposal.undo }] : []))
    .sort((a, b) => (a.undo.order ?? 0) - (b.undo.order ?? 0));
}

const find = (messages: readonly ChatMessage[], messageId: string, proposalId: string) =>
  messages.find((m) => m.id === messageId)?.proposals?.find((p) => p.id === proposalId);

/** What was applied after a proposal; its id is unique only within its message. */
export function laterThan(messages: readonly ChatMessage[], messageId: string, proposalId: string): ProposalUndo[] {
  const applied = appliedIn(messages);
  const at = applied.findIndex((entry) => entry.messageId === messageId && entry.proposal.id === proposalId);
  return at < 0 ? [] : applied.slice(at + 1).map(({ undo }) => undo);
}

/** The chat changes with every word of a reply; the cards above it do not. */
const views = new WeakMap<ChatProposal, { cv: CvDetail; later: ProposalUndo[]; view: ProposalView }>();

export function viewInChat(messages: readonly ChatMessage[], messageId: string, proposalId: string, cv: CvDetail): ProposalView {
  const proposal = find(messages, messageId, proposalId);
  if (!proposal) return { state: 'invalid', canUndo: false, changes: [], originals: [] };
  const later = laterThan(messages, messageId, proposalId);
  const known = views.get(proposal);
  if (known?.cv === cv && known.later.length === later.length && known.later.every((undo, i) => undo === later[i])) return known.view;
  const view = proposalView(proposal, cv, later);
  views.set(proposal, { cv, later, view });
  return view;
}

/** A proposal that is no longer applied keeps its record only while it holds text that is nowhere else. */
function asPending(messages: ChatMessage[], messageId: string, proposal: ChatProposal, cv: CvDetail): ChatMessage[] {
  const chat = withProposal(messages, messageId, proposal.id, { status: 'pending' });
  const hasText = viewInChat(chat, messageId, proposal.id, cv).originals.length > 0;
  return hasText ? chat : withProposal(chat, messageId, proposal.id, { undo: undefined });
}

/** Applied proposals of which nothing is left in the CV count as pending, the last one first. */
function withoutGone(messages: ChatMessage[], cv: CvDetail): ChatMessage[] {
  return appliedIn(messages).reduceRight((chat, { messageId, proposal }) =>
    viewInChat(chat, messageId, proposal.id, cv).canUndo ? chat : asPending(chat, messageId, proposal, cv), messages);
}

/** Applies a proposal that changes the CV; null when it cannot be applied. */
export function applyInChat(messages: ChatMessage[], messageId: string, proposalId: string, cv: CvDetail): { cv: CvDetail; messages: ChatMessage[] } | null {
  const proposal = find(messages, messageId, proposalId);
  const next = proposal ? cvAfterProposal(cv, proposal) : null;
  if (!next) return null;
  const chat = withoutGone(messages, cv);
  const order = Math.max(0, ...appliedIn(chat).map(({ undo }) => undo.order ?? 0)) + 1;
  return { cv: next, messages: withProposal(chat, messageId, proposalId, { status: 'applied', undo: { ...undoRecord(cv, next), order } }) };
}

export interface UndoneInChat extends Undone {
  /** Some of the original is not back: the person had put their own there, or nothing. */
  isPartial: boolean;
  messages: ChatMessage[];
  /** Leads back from what the CV says now; null when the proposal was only skipped. */
  record: ProposalUndo | null;
}

/** Takes back an applied proposal, or the decision to skip one. */
export function undoInChat(messages: ChatMessage[], messageId: string, proposalId: string, cv: CvDetail): UndoneInChat | null {
  const proposal = find(messages, messageId, proposalId);
  if (!proposal) return null;
  const { undo } = proposal;
  if (proposal.status !== 'applied' || !undo) {
    return { cv, overwritten: false, isPartial: false, record: null, messages: withProposal(messages, messageId, proposalId, { status: 'pending' }) };
  }
  const applied = appliedIn(messages);
  const later = applied.slice(applied.findIndex((entry) => entry.proposal === proposal) + 1);
  const above = later.map((entry) => entry.undo);
  const record = undoBelow(undo, above);
  const undone = undoProposal(cv, record);
  const rest = withoutUndone(undo, above);
  const chat = later.reduce((all, entry, i) =>
    withProposal(all, entry.messageId, entry.proposal.id, { undo: rest[i] }), messages);
  const next = withoutGone(asPending(chat, messageId, proposal, undone.cv), undone.cv);
  return {
    cv: undone.cv,
    record,
    messages: next,
    overwritten: undone.overwritten || record.overwritten,
    isPartial: viewInChat(next, messageId, proposalId, undone.cv).originals.length > 0,
  };
}
