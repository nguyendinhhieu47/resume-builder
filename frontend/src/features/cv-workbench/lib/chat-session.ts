/**
 * @file chat-session.ts
 * @description The open AI chats, one per CV, outside React: a reply on its way belongs to the CV
 * and not to the panel that asked, so the panel can close and open again without losing it. It is
 * whose the CV is: stored in that person's part of the browser, and sent only while they are here.
 */

import type { AiChatAttachment, AiChatEvent, AiProvider } from '../../../contracts/ai.contract.ts';
import type { CreditOutcome } from '@/features/ai-credits';
import { resolveMigratedDocumentId } from '../../../lib/workspace/document-moves.ts';
import { holdsOriginal } from '../../../lib/workspace/spare-room.ts';
import { registerWorkspaceCleanupHook, type WorkspaceScope } from '../../../lib/workspace/storage.ts';
import { isSamePerson, type WorkOwner } from '../../../lib/workspace/work-owner.ts';
import type { ChatProposal } from './ai-proposal.ts';
import { createDraftKeeper, loadChatDraft } from './chat-draft-store.ts';
import {
  forgetChat, hasChat, loadChat, saveChat, wasCleared, type AnswerNotice, type ChatMessage,
} from './chat-history-store.ts';
import { cutOff, hasContent, historyOf, nameOnly, noticeOfError } from './chat-messages.ts';
import { EMPTY_CHAT, type ChatState, type Question } from './chat-state.ts';
import { ChatRefusal, type ChatNotice } from './chat-stream.ts';
import { createChatTurns } from './chat-turns.ts';
import { createDeltaBuffer, type DeltaBuffer } from './delta-buffer.ts';
import { withProposal } from './with-proposal.ts';

export type { ChatState, Question, ReplyRequest } from './chat-state.ts';

const sessions = new Map<string, ChatSession>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

let sequence = 0;
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(sequence += 1)}`;

export class ChatSession {
  key: string;
  readonly owner: WorkOwner;
  private state: ChatState;
  /** Where it was read or written last. */
  private scope: WorkspaceScope;
  private isStored = true;
  /** Where the stored copy still is, when the chat could not be stored under its new key. */
  private storedAt: string | null = null;
  private isDropped = false;
  /** The reply that is coming in, and what it answers. */
  private runningId: string | null = null;
  private question: Question | null = null;
  private readonly draftKeeper;
  /** What was found out about credits of messages that were not there any more. */
  private readonly lateCredits = new Map<string, CreditOutcome>();
  private readonly turns = createChatTurns();
  private buffer: DeltaBuffer | null = null;

  constructor(key: string, owner: WorkOwner) {
    this.key = key;
    this.owner = owner;
    this.scope = owner.scope();
    this.state = { ...EMPTY_CHAT, messages: loadChat(key, this.scope) };
    const typed = loadChatDraft(key, this.scope);
    if (typed) this.state = { ...this.state, draft: typed.text, lostFiles: typed.files };
    this.draftKeeper = createDraftKeeper(() => {
      const { draft, attachments, lostFiles } = this.state;
      const files = [...attachments.map(({ name }) => name), ...lostFiles];
      return { docKey: this.key, text: draft, files, scope: this.owner.scope() };
    }, typed);
  }

  getState = (): ChatState => this.state;

  /** Neither said, typed nor refused anything. */
  isEmpty = () =>
    this.state.messages.length === 0 && this.isComposerEmpty() && !this.state.refusal && this.state.lostFiles.length === 0;

  update(patch: Partial<ChatState>): void {
    if (this.isDropped) return;
    this.state = { ...this.state, ...patch };
    if ('lostFiles' in patch) this.onComposed();
    else if ('draft' in patch || 'attachments' in patch) this.onComposed(this.isComposerEmpty());
    emit();
  }

  private isComposerEmpty = () => this.state.draft === '' && this.state.attachments.length === 0;

  /** The composer has changed. What is missing of a question is not missed once it is emptied. */
  private onComposed(isEmptied = false): void {
    const { attachments, lostFiles } = this.state;
    const isThere = (name: string) => attachments.some((file) => file.name === name);
    this.state = { ...this.state, lostFiles: isEmptied ? [] : lostFiles.filter((name) => !isThere(name)) };
    this.draftKeeper.changed();
  }

  private setMessages(messages: ChatMessage[], store = true): void {
    if (this.isDropped) return;
    if (store) this.store(messages);
    this.update({ messages });
  }

  private store(messages: ChatMessage[]): void {
    // Nothing to write, also not an empty chat: after signing out there is to be no trace of the CV.
    // But when there was a chat here, an empty one tells other tabs that it was cleared.
    const wasEmpty = this.state.messages.length === 0 && loadChat(this.key, this.owner.scope()).length === 0;
    if (messages.length === 0 && this.isStored && wasEmpty) return;
    const cut = (m: ChatMessage) => (m.id === this.runningId ? cutOff(m, this.question?.provider) : m);
    this.scope = this.owner.scope();
    this.isStored = saveChat(this.key, messages.map(cut), this.scope, this.storedAt);
    if (!this.isStored) return;
    this.storedAt = null;
    this.draftKeeper.letGo();
  }

  /** The page may go now: writes down what is typed, and as much of a running reply as there is. */
  keep(): void {
    this.draftKeeper.flush();
    this.buffer?.flushNow();
    const { runningId } = this;
    // Unless the chat was cleared in another tab since.
    if (runningId && this.isInStorage([runningId])) this.store(this.state.messages);
  }

  private isInStorage = (ids: string[]) => loadChat(this.key, this.owner.scope()).some((m) => ids.includes(m.id));

  /** What is stored here was cleared in another tab. A chat that found no room, or made some, was not. */
  private isClearedElsewhere(): boolean {
    const scope = this.owner.scope();
    const isSamePlace = scope.prefix === this.scope.prefix && scope.storage === this.scope.storage;
    return this.isStored && isSamePlace && wasCleared(this.key, scope, this.state.messages);
  }

  /** Changes messages and stores them at once: the CV has the change too, whatever happens next. */
  edit(change: (messages: ChatMessage[]) => ChatMessage[]): void {
    const messages = change(this.state.messages);
    if (messages !== this.state.messages) this.setMessages(messages);
  }

  private patchMessage(id: string, patch: (message: ChatMessage) => ChatMessage, store = false): void {
    this.setMessages(this.state.messages.map((m) => (m.id === id ? patch(m) : m)), store);
  }

  /** Takes over what another tab stored, unless this tab holds something newer. */
  refresh(): void {
    if (this.turns.isRunning() || !this.isStored || this.state.applying.length > 0) return;
    const scope = this.owner.scope();
    const { messages } = this.state;
    let stored = loadChat(this.key, scope);
    const isOurs = ({ id }: ChatMessage) => messages.some((m) => m.id === id);
    const missing = messages.filter(({ id }) => !stored.some((m) => m.id === id));
    if (scope.prefix !== this.scope.prefix || scope.storage !== this.scope.storage) {
      // The guest's work was kept in an account, and what this tab has may not have got there.
      stored = [...stored.filter((m) => !isOurs(m)), ...messages];
      this.scope = scope;
    } else if (missing.some(holdsOriginal) || (missing.length > 0 && !wasCleared(this.key, scope, messages))) {
      // The browser had no room for all of it. On the page nothing goes without being asked.
      const newer = new Map(stored.map((m) => [m.id, m]));
      stored = [...messages.map((m) => newer.get(m.id) ?? m), ...stored.filter((m) => !isOurs(m))];
    }
    if (JSON.stringify(stored) !== JSON.stringify(messages)) this.update({ messages: stored });
  }

  /** Resolves to false when the question was not sent: it was empty, a reply is still running, or its author is not here. */
  async ask(asked: Question): Promise<boolean> {
    const { text, attachments, openReply } = asked;
    const content = text.trim();
    if ((!content && attachments.length === 0) || this.turns.isRunning() || this.isDropped) return false;
    if (this.owner.access() !== 'open') return false;
    this.refresh();

    const now = new Date().toISOString();
    const question: ChatMessage = { id: newId('u'), role: 'user', text: content, createdAt: now };
    if (attachments.length > 0) question.attachments = attachments.map(nameOnly);
    const id = newId('a');
    const history = historyOf([...this.state.messages, question]);

    const turn = this.turns.start();
    const buffer = createDeltaBuffer((delta) => this.patchMessage(id, (m) => ({ ...m, text: m.text + delta })));
    this.buffer = buffer;
    this.runningId = id;
    this.question = asked;
    const wasStored = this.isStored;
    const isFirst = !hasChat(this.key, this.owner.scope());
    // Stored now: the composer has let go of the question, and the page can go while the reply runs.
    this.edit((messages) => [...messages, question, { id, role: 'assistant', text: '', createdAt: now }]);
    this.update({ isRunning: true, tool: null, settledId: null, refusal: null });

    let notice: ChatNotice | undefined = 'cut'; // Until the answer says that it is complete.
    try {
      // From here on it is known which AI it is, and a credit can be taken.
      const onSend = () => this.keep();
      for await (const event of openReply({ history, signal: turn.signal, onSend })) {
        if (turn.signal.aborted) break;
        if (event.type === 'done') notice = undefined;
        if (event.type === 'error') {
          notice = this.noticeOfError(id, asked.provider);
          break;
        }
        this.handle(event, id, buffer, asked.provider);
      }
    } catch (error) {
      if (error instanceof ChatRefusal) {
        if (!this.turns.finish(turn)) return true;
        this.unstore([question.id, id], isFirst, wasStored);
        this.takeBack(asked, error);
        return true;
      }
      notice = this.noticeOfError(id, 'builtin');
    }
    if (!turn.signal.aborted) buffer.flushNow();
    // A stopped turn was settled and stored when it was stopped; the next one may be running.
    if (this.turns.finish(turn)) this.settle(id, notice);
    return true;
  }

  /** Sends what is in the composer; `send` resolves to false when it was not sent. */
  async sendDraft(send: (text: string, attachments: AiChatAttachment[]) => Promise<boolean>): Promise<void> {
    const { draft, attachments, lostFiles, isRunning } = this.state;
    if (isRunning || (!draft.trim() && attachments.length === 0)) return;
    this.draftKeeper.hold();
    this.update({ draft: '', attachments: [] });
    if (await send(draft, attachments)) return;
    this.update({ draft, attachments, lostFiles });
    this.draftKeeper.letGo();
  }

  private message = (id: string) => this.state.messages.find((m) => m.id === id);

  private noticeOfError(id: string, provider?: AiProvider): ChatNotice {
    this.buffer?.flushNow();
    return noticeOfError(this.message(id), provider);
  }

  /** A refused question leaves the chat, and when it was the first there is none. */
  private unstore(ids: string[], isFirst: boolean, wasStored: boolean): void {
    this.buffer = null;
    this.runningId = null;
    this.question = null;
    const isInStorage = this.isInStorage(ids);
    const messages = this.state.messages.filter((m) => !ids.includes(m.id));
    const isGone = isInStorage && isFirst && messages.length === 0;
    if (isGone) forgetChat(this.key, this.owner.scope());
    // There was no room for the question, or another tab has cleared the chat.
    if (!isInStorage) this.isStored = wasStored;
    this.setMessages(messages, isInStorage && !isGone);
  }

  /** The question goes back to where it was typed, before anything written since. */
  private takeBack({ text, attachments }: Question, { failure, later }: ChatRefusal): void {
    const { draft, attachments: added } = this.state;
    // Asked again as it stands there already, from a suggestion for one.
    const isThere = draft === text || draft.startsWith(`${text}\n`);
    this.draftKeeper.returns();
    this.update({
      isRunning: false,
      tool: null,
      refusal: failure,
      draft: isThere ? draft : [text, draft].filter((words) => words.trim()).join('\n'),
      attachments: [...attachments, ...added],
    });
    void later?.then((credit) => {
      if (this.state.refusal === failure) this.update({ refusal: { ...failure, credit } });
    });
  }

  private handle(event: AiChatEvent, id: string, buffer: DeltaBuffer, asked?: AiProvider): void {
    if (event.type === 'delta') buffer.push(event.delta ?? '');
    else buffer.flushNow();
    if (event.provider === 'builtin' && asked && asked !== 'builtin') {
      const message = this.message(id);
      if (message && !message.insteadOf) this.patchMessage(id, (m) => ({ ...m, insteadOf: asked }));
    }
    if (event.type === 'credit' && event.outcome) {
      const { outcome } = event;
      this.patchMessage(id, (m) => ({ ...m, credit: outcome }));
    }
    if (event.type === 'notice') this.addNotice(id, event.code);
    // The rules quote what they propose, line by line (model-text.ts).
    if (event.provider === 'builtin' && /^>/m.test(event.delta ?? '')) {
      this.patchMessage(id, (m) => ({ ...m, isModelText: true }));
    }
    if (event.type === 'tool_start' && event.toolName) {
      const { toolName } = event;
      this.patchMessage(id, (m) => ({ ...m, toolSteps: [...new Set([...(m.toolSteps ?? []), toolName])] }));
      this.update({ tool: toolName });
    }
    if (event.type === 'tool_done') this.update({ tool: null });
    if (event.type === 'proposal' && event.proposal) {
      const { after: _result, ...rest } = event.proposal;
      void _result; // The card computes it for the CV as it is then.
      const proposal: ChatProposal = { ...rest, status: 'pending' };
      this.patchMessage(id, (m) => ({ ...m, proposals: [...(m.proposals ?? []), proposal] }));
    }
  }

  private addNotice(id: string, code?: string): void {
    if (code !== 'ANSWER_CUT' && code !== 'INPUT_SHORTENED') return;
    // The same chat is as long at the next question; once is enough.
    const isKnown = (m: ChatMessage) => m.notices?.includes(code) && (code === 'INPUT_SHORTENED' || m.id === id);
    if (this.state.messages.some(isKnown)) return;
    this.patchMessage(id, (m) => ({ ...m, notices: [...(m.notices ?? []), code satisfies AnswerNotice] }));
  }

  private settle(id: string, notice?: ChatNotice): void {
    const message = this.message(id);
    const credit = notice && message && !message.credit ? this.question?.findCredit?.(hasContent(message)) : undefined;
    this.buffer = null;
    this.runningId = null;
    this.question = null;
    const checking = credit && ({ credit: 'checking' } as const);
    this.patchMessage(id, (m) => (notice ? { ...m, notice, stopped: true, ...checking } : m), !this.isClearedElsewhere());
    this.update({ isRunning: false, tool: null, settledId: id });
    void credit?.then((outcome) => {
      // The chat may have been cleared meanwhile, also in another tab.
      this.refresh();
      if (this.message(id)) this.patchMessage(id, (m) => ({ ...m, credit: outcome }), true);
      else this.lateCredits.set(id, outcome);
    });
  }

  stop(): void {
    if (!this.turns.isRunning()) return;
    this.buffer?.flushNow();
    this.turns.stop();
    if (this.runningId) this.settle(this.runningId, 'stopped');
  }

  /** Empties the chat and returns the way back. */
  clear(): () => void {
    this.stop();
    const { messages } = this.state;
    this.setMessages([]);
    this.update({ settledId: null, refusal: null });
    return () => this.edit((now) => {
      const missing = messages
        .filter(({ id }) => !now.some((m) => m.id === id))
        .map((m) => (this.lateCredits.has(m.id) ? { ...m, credit: this.lateCredits.get(m.id) } : m));
      return missing.length > 0 ? [...missing, ...now] : now;
    });
  }

  /**
   * Ends the chat without a trace: the workspace it belongs to is gone. An "Undo" still on screen
   * or a letter still being created must not bring it back into the next person's.
   */
  drop(): void {
    this.isDropped = true;
    this.draftKeeper.cancel();
    this.turns.stop();
    this.buffer = null;
    this.runningId = null;
    this.question = null;
    this.state = EMPTY_CHAT;
  }

  /** Somebody else has opened a CV with this key. Tells nobody: it happens while that is drawn. */
  leave(): void {
    if (this.turns.isRunning()) this.store(this.state.messages);
    this.draftKeeper.flush();
    this.drop();
  }

  setProposal(messageId: string, proposalId: string, patch: Partial<ChatProposal>): void {
    this.edit((messages) => withProposal(messages, messageId, proposalId, patch));
  }

  moveTo(key: string): void {
    this.storedAt ??= this.key;
    this.draftKeeper.leaveKey();
    this.key = key;
    this.store(this.state.messages);
    this.draftKeeper.enterKey();
  }
}

/** The chat of a CV `owner` has open, also under an id that a guest import has replaced since. */
export function chatSession(docKey: string, owner: WorkOwner): ChatSession {
  const id = resolveMigratedDocumentId(docKey);
  const open = sessions.get(id);
  if (open && isSamePerson(open.owner, owner)) return open;
  open?.leave();
  for (const [key, session] of sessions) {
    if (session === open || resolveMigratedDocumentId(key) !== id || !isSamePerson(session.owner, owner)) continue;
    sessions.delete(key);
    session.key = id;
    sessions.set(id, session);
    return session;
  }
  const session = new ChatSession(id, owner);
  sessions.set(id, session);
  return session;
}

/** The CV on screen got its first id: its chat goes along, unless that id has one already. */
export function followChatId(from: string, to: string, owner: WorkOwner): void {
  const source = chatSession(from, owner);
  const target = chatSession(to, owner);
  if (source === target || target.getState().messages.length > 0 || source.isEmpty()) return;
  sessions.delete(source.key);
  source.moveTo(target.key);
  sessions.set(target.key, source);
  emit();
}

/** Call it when the page may go: a phone can end it at any time once it is hidden. */
export const keepChats = (): void => sessions.forEach((session) => session.keep());

export function subscribeChats(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** During server rendering there is no chat; one object, as useSyncExternalStore requires. */
export const emptyChatState = () => EMPTY_CHAT;

registerWorkspaceCleanupHook((whose, { isElsewhere }) => {
  for (const [key, session] of sessions) {
    // An account's chat that waits for its author is not the guest's, nor is what a guest has
    // begun since another tab ended the one before.
    if (whose === 'guest' && (!session.owner.isGuest || (isElsewhere && session.owner.access() === 'open'))) continue;
    session.drop();
    sessions.delete(key);
  }
  emit();
});
