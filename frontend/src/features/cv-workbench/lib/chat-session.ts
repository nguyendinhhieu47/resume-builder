/**
 * @file chat-session.ts
 * @description The open AI chats, one per CV, outside React: a reply on its way belongs to the CV
 * and not to the panel that asked, so the panel can close and open again without losing it.
 */

import type { AiChatAttachment, AiChatEvent, AiProvider } from '../../../contracts/ai.contract.ts';
import type { AiFailure, CreditOutcome } from '@/features/ai-credits';
import { resolveMigratedDocumentId } from '../../../lib/workspace/document-moves.ts';
import { registerWorkspaceCleanupHook } from '../../../lib/workspace/storage.ts';
import type { ChatProposal } from './ai-proposal.ts';
import { loadChat, removeChat, saveChat, type AnswerNotice, type ChatMessage } from './chat-history-store.ts';
import { ChatRefusal, type ChatNotice } from './chat-stream.ts';
import { createChatTurns } from './chat-turns.ts';
import { createDeltaBuffer, type DeltaBuffer } from './delta-buffer.ts';
import { withProposal } from './with-proposal.ts';

/** How many messages a question takes along. */
const HISTORY_LENGTH = 12;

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
  /** Why the last question came back to the composer. */
  refusal: AiFailure | null;
}

export interface ReplyRequest {
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal: AbortSignal;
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

const EMPTY: ChatState = {
  messages: [], isRunning: false, tool: null, settledId: null, applying: [], draft: '', attachments: [],
  refusal: null,
};

const sessions = new Map<string, ChatSession>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

let sequence = 0;
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(sequence += 1)}`;

/** What a credit is spent on. */
const hasContent = ({ text, proposals }: ChatMessage) => text !== '' || Boolean(proposals?.length);

/** Files are named in the chat; their text went with the question and would fill the storage. */
const nameOnly = ({ id, name, size }: AiChatAttachment): AiChatAttachment => ({ id, name, size });

export class ChatSession {
  key: string;
  private state: ChatState;
  private isStored = true;
  private isDropped = false;
  /** The reply that is coming in, and what it answers. */
  private runningId: string | null = null;
  private question: Question | null = null;
  private readonly turns = createChatTurns();
  private buffer: DeltaBuffer | null = null;

  constructor(key: string) {
    this.key = key;
    this.state = { ...EMPTY, messages: loadChat(key) };
  }

  getState = (): ChatState => this.state;

  update(patch: Partial<ChatState>): void {
    if (this.isDropped) return;
    this.state = { ...this.state, ...patch };
    emit();
  }

  private setMessages(messages: ChatMessage[], store = true): void {
    if (this.isDropped) return;
    if (store) {
      // A page that is reloaded now has a reply that was cut off.
      const cut = (m: ChatMessage): ChatMessage => (m.id === this.runningId ? { ...m, notice: 'cut', stopped: true } : m);
      this.isStored = saveChat(this.key, messages.map(cut));
    }
    this.update({ messages });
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
    const stored = loadChat(this.key);
    if (JSON.stringify(stored) !== JSON.stringify(this.state.messages)) this.update({ messages: stored });
  }

  /** Resolves to false when the question was not sent: it was empty, or a reply is still running. */
  async ask(asked: Question): Promise<boolean> {
    const { text, attachments, openReply } = asked;
    const content = text.trim();
    if ((!content && attachments.length === 0) || this.turns.isRunning() || this.isDropped) return false;
    this.refresh();

    const now = new Date().toISOString();
    const question: ChatMessage = { id: newId('u'), role: 'user', text: content, createdAt: now };
    if (attachments.length > 0) question.attachments = attachments.map(nameOnly);
    const id = newId('a');
    const history = [...this.state.messages.filter((m) => m.text !== ''), question]
      .slice(-HISTORY_LENGTH)
      .map((m) => ({ role: m.role, content: m.text }));

    const turn = this.turns.start();
    const buffer = createDeltaBuffer((delta) => this.patchMessage(id, (m) => ({ ...m, text: m.text + delta })));
    this.buffer = buffer;
    this.runningId = id;
    this.question = asked;
    const reply: ChatMessage = { id, role: 'assistant', text: '', createdAt: now };
    this.update({
      messages: [...this.state.messages, question, reply], isRunning: true, tool: null, settledId: null, refusal: null });

    let notice: ChatNotice | undefined = 'cut'; // Until the answer says that it is complete.
    try {
      for await (const event of openReply({ history, signal: turn.signal })) {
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
        if (this.turns.finish(turn)) this.takeBack([question.id, id], asked, error.failure);
        return true;
      }
      notice = this.noticeOfError(id, 'builtin');
    }
    if (!turn.signal.aborted) buffer.flushNow();
    // A stopped turn was settled and stored when it was stopped; the next one may be running.
    if (this.turns.finish(turn)) this.settle(id, notice);
    return true;
  }

  private message = (id: string) => this.state.messages.find((m) => m.id === id);

  /** Only the person's own AI has settings of theirs to look at. */
  private noticeOfError(id: string, provider?: AiProvider): ChatNotice {
    this.buffer?.flushNow();
    if (provider && provider !== 'builtin' && provider !== 'ezcv') return 'provider';
    return this.message(id)?.text ? 'cut' : 'failed';
  }

  /** The question goes back to where it was typed, before anything written since. */
  private takeBack(ids: string[], { text, attachments }: Question, refusal: AiFailure): void {
    this.buffer = null;
    this.runningId = null;
    this.question = null;
    this.setMessages(this.state.messages.filter((m) => !ids.includes(m.id)));
    const { draft, attachments: added } = this.state;
    // Asked again as it stands there already, from a suggestion for one.
    const isThere = draft === text || draft.startsWith(`${text}\n`);
    this.update({
      isRunning: false,
      tool: null,
      refusal,
      draft: isThere ? draft : [text, draft].filter((words) => words.trim()).join('\n'),
      attachments: [...attachments, ...added],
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
    this.patchMessage(id, (m) => (notice ? { ...m, notice, stopped: true, ...checking } : m), true);
    this.update({ isRunning: false, tool: null, settledId: id });
    void credit?.then((outcome) => this.patchMessage(id, (m) => ({ ...m, credit: outcome }), true));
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
      const missing = messages.filter(({ id }) => !now.some((m) => m.id === id));
      return missing.length > 0 ? [...missing, ...now] : now;
    });
  }

  /**
   * Ends the chat without a trace: the workspace it belongs to is gone. An "Undo" still on screen
   * or a letter still being created must not bring it back into the next person's.
   */
  drop(): void {
    this.isDropped = true;
    this.turns.stop();
    this.buffer = null;
    this.runningId = null;
    this.question = null;
    this.state = EMPTY;
  }

  setProposal(messageId: string, proposalId: string, patch: Partial<ChatProposal>): void {
    this.edit((messages) => withProposal(messages, messageId, proposalId, patch));
  }

  moveTo(key: string): void {
    this.isStored = saveChat(key, this.state.messages);
    removeChat(this.key);
    this.key = key;
  }
}

/** The chat of a CV, also under an id that a guest import has replaced since. */
export function chatSession(docKey: string): ChatSession {
  const id = resolveMigratedDocumentId(docKey);
  const open = sessions.get(id);
  if (open) return open;
  for (const [key, session] of sessions) {
    if (resolveMigratedDocumentId(key) !== id) continue;
    sessions.delete(key);
    session.key = id;
    sessions.set(id, session);
    return session;
  }
  const session = new ChatSession(id);
  sessions.set(id, session);
  return session;
}

/** The CV on screen got its first id: its chat goes along, unless that id has one already. */
export function followChatId(from: string, to: string): void {
  const source = chatSession(from);
  const target = chatSession(to);
  if (source === target || target.getState().messages.length > 0 || source.getState().messages.length === 0) return;
  sessions.delete(source.key);
  source.moveTo(target.key);
  sessions.set(target.key, source);
  emit();
}

export function subscribeChats(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** During server rendering there is no chat; one object, as useSyncExternalStore requires. */
export const emptyChatState = () => EMPTY;

registerWorkspaceCleanupHook(() => {
  for (const session of sessions.values()) session.drop();
  sessions.clear();
  emit();
});
