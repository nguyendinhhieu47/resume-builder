/**
 * @file chat-draft-store.ts
 * @description What is typed for the AI and not sent, and a question that came back unanswered: one
 * per CV, kept in this browser until it is sent or emptied. Of its files only the names are kept:
 * their text would fill the storage.
 */

import { createLateWrite } from '../../../lib/late-write.ts';
import { resolveMigratedDocumentId } from '../../../lib/workspace/document-moves.ts';
import { readScopeJson, removeScopeKey, writeScopeRaw } from '../../../lib/workspace/scope-storage.ts';
import { writeWithSpareRoom } from '../../../lib/workspace/spare-room.ts';
import { documentScopedKey, WORKSPACE_KEYS, type WorkspaceScope } from '../../../lib/workspace/storage.ts';

export interface ChatDraft {
  text: string;
  files: string[];
  /** It was never sent. Without this it is a question that came back. */
  isTyped?: boolean;
}

const keyOf = (docKey: string) => documentScopedKey(WORKSPACE_KEYS.chatQuestion, resolveMigratedDocumentId(docKey));

export function loadChatDraft(docKey: string, scope: WorkspaceScope): ChatDraft | null {
  const stored = readScopeJson<Partial<ChatDraft> | null>(scope, keyOf(docKey), null);
  if (typeof stored?.text !== 'string') return null;
  return {
    text: stored.text,
    files: Array.isArray(stored.files) ? stored.files : [],
    isTyped: stored.isTyped === true,
  };
}

const isEmpty = ({ text, files }: ChatDraft) => !text.trim() && files.length === 0;

/** An empty draft removes it. Chats give way only to a question that came back. */
function saveChatDraft(docKey: string, draft: ChatDraft, scope: WorkspaceScope): void {
  const key = keyOf(docKey);
  if (isEmpty(draft)) return removeScopeKey(scope, key);
  const write = () => writeScopeRaw(scope, key, JSON.stringify(draft));
  if (!write() && !draft.isTyped) writeWithSpareRoom(scope, write);
}

interface Composer {
  docKey: string;
  text: string;
  files: string[];
  scope: WorkspaceScope;
}

/** Keeps what the composer of one chat holds; `read` says what that is now. */
export function createDraftKeeper(read: () => Composer, stored: ChatDraft | null) {
  /** The composer has a question that came back: that is stored at once. */
  let isReturned = stored !== null && !stored.isTyped;
  /** On its way to the chat, and not stored there yet: until then it stays stored here. */
  let held: Pick<Composer, 'text' | 'files'> | null = null;
  const all = (): Composer => {
    const now = read();
    if (!held) return now;
    const text = [held.text, now.text].filter((words) => words.trim()).join('\n');
    return { ...now, text, files: [...held.files, ...now.files] };
  };
  const write = () => {
    const { docKey, scope, text, files } = all();
    saveChatDraft(docKey, isReturned ? { text, files } : { text, files, isTyped: true }, scope);
  };
  const later = createLateWrite(write);
  const now = () => {
    later.cancel();
    write();
  };

  const changed = () => {
    const isEmptied = isEmpty(all());
    if (isEmptied) isReturned = false;
    if (isEmptied || isReturned) now();
    else later.schedule();
  };

  return {
    changed,
    /** What the composer has is being sent: call it before the composer is emptied. */
    hold(): void {
      const { text, files } = read();
      held = { text, files };
    },
    /** The chat has stored what was held, or it was not sent. */
    letGo(): void {
      if (!held) return;
      held = null;
      changed();
    },
    /** Call it before the question is back in the composer. */
    returns(): void {
      held = null;
      isReturned = true;
    },
    /** The CV gets another key: call it before and after. */
    leaveKey(): void {
      later.cancel();
      const { docKey, scope } = read();
      saveChatDraft(docKey, { text: '', files: [] }, scope);
    },
    enterKey(): void {
      if (!isEmpty(all())) now();
    },
    flush: later.flush,
    cancel: later.cancel,
  };
}
