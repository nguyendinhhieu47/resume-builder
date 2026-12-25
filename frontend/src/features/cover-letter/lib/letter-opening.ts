/** Finds the letter to open, and runs an open one: its saves, its draft and what comes of them. */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { ApiError } from '@/lib/api-client';
import { completeLetterContent } from '@/lib/workspace/complete-content';
import { resolveMigratedDocumentId } from '@/lib/workspace/document-moves';
import { fetchServerDocument, fetchWorkspaceDocumentById } from '@/lib/workspace/documents-repo';
import { serverUpdatedAtOf, UNKNOWN_SERVER_VERSION } from '@/lib/workspace/local-edits';
import { createDefaultCoverLetterContent, documentTypeOf, toCoverLetterDetail } from '@/lib/workspace/seed-data';
import { isTabOnly } from '@/lib/workspace/tab-only';
import { hasActiveClientSession, type StoredDocumentRecord } from '@/lib/workspace/types';
import { createWorkOwner, type WorkOwner } from '@/lib/workspace/work-owner';

import { DEFAULT_LETTER_DESIGN, withContent } from './letter-content';
import { letterOf, saysTheSame } from './letter-draft';
import { letterDrafts } from './letter-drafts';
import { lettersWithJobPost, moveJobPost } from './letter-job-post';
import { clearLetterDraft, readLetterDraft, readNewLetterDrafts } from './letter-draft-store';
import { holdLetter, releaseLetter } from './letter-lock';
import { createLetterSaver } from './letter-persistence';
import { createLetterRequests, saveProblemOf, type SaveProblem } from './letter-requests';
import {
  draftOf,
  forgetLeft,
  keepDraft,
  missingLetter,
  storeDraft,
  takeOverLetter,
  type LetterSaveState,
  type LetterSession,
  type MissingLetter,
} from './letter-session';
import { forgetUnsentLetter, openStoredLetter, type OpenedLetter, type UnsentLetter } from './letter-unsent';
import { createLetterWrites } from './letter-writes';

export interface OpenOptions {
  owner: WorkOwner;
  documentId?: string;
  /** The document that is updated; without it the first save creates one. */
  savedId?: string;
  cameFrom?: string;
  basedOn?: string;
  /** The server's letter of that version. */
  server?: CoverLetterDetail;
  chosenUnsentId?: string;
  /** Of the draft that is opened, see `letter-writes.ts`. */
  pendingWrites?: string[];
  unsent?: UnsentLetter | null;
  isUnsaved: boolean;
  /** It went to the trash while it was open. */
  isTrashed?: boolean;
}

export type FoundLetter =
  /** The id is a CV's, which must never be opened, and then saved, as a letter. */
  | { phase: 'cv' }
  /** It has to be restored before it is edited. */
  | { phase: 'trashed'; documentId: string; owner: WorkOwner }
  | ({ phase: 'missing' } & MissingLetter)
  | { phase: 'found'; letter: CoverLetterDetail; options: OpenOptions; isRecovered: boolean };

export const complete = (letter: CoverLetterDetail) => withContent(letter, completeLetterContent(letter.content));

function newLetter(title: string, id: string): CoverLetterDetail {
  const now = new Date().toISOString();
  return {
    id,
    docType: 'cover_letter',
    title,
    slug: 'cover-letter',
    templateId: 'harvard-ats-clean',
    designConfig: DEFAULT_LETTER_DESIGN,
    content: createDefaultCoverLetterContent(),
    isPublic: false,
    createdAt: now,
    updatedAt: now,
  };
}

/** The last new letter that was left unsaved and is not open in another tab, or an empty one. */
export async function findNewLetter(title: string): Promise<{ letter: CoverLetterDetail; options: OpenOptions }> {
  const owner = createWorkOwner();
  const drafts = readNewLetterDrafts(owner.scope());
  // The one the AI is writing for comes first. It, or its job post, can be all there is of a letter.
  const ids = [...letterDrafts.newLetters(owner), ...drafts.map((draft) => draft.id), ...lettersWithJobPost(owner.scope())];
  for (const id of ids) {
    if (!(await holdLetter(id))) continue;
    const draft = drafts.find((item) => item.id === id);
    const letter = draft ? complete(letterOf(draft)) : newLetter(title, id);
    return { letter, options: { owner, isUnsaved: draft?.pending === true } };
  }
  const id = crypto.randomUUID();
  await holdLetter(id);
  return { letter: newLetter(title, id), options: { owner, isUnsaved: false } };
}

const openOptions = (owner: WorkOwner, documentId: string, opened: OpenedLetter): OpenOptions => ({
  owner,
  documentId,
  savedId: documentId,
  basedOn: opened.basedOn,
  server: opened.server,
  chosenUnsentId: opened.chosenUnsentId,
  unsent: opened.unsent,
  isUnsaved: opened.isRecovered,
});

/** `null` when it is no longer wanted. */
export async function findLetter(urlId: string, isWanted: () => boolean): Promise<FoundLetter | null> {
  const movedId = resolveMigratedDocumentId(urlId);
  const reader = createWorkOwner();
  const stored = await fetchWorkspaceDocumentById(movedId, reader);
  if (!isWanted()) return null;
  const missing = missingLetter(urlId);
  const { owner } = missing;
  // What was read for one person is not opened, and then saved, as another's.
  const isTheirs = stored !== null && reader.access() !== 'other-account';
  if (isTheirs && documentTypeOf(stored) === 'resume') return { phase: 'cv' };
  if (isTheirs && stored.deletedAt) return { phase: 'trashed', documentId: stored.id, owner };
  const draft = takeOverLetter([urlId, movedId], owner) ?? missing.draft;
  if (isTheirs) {
    const opened = openStoredLetter(owner.scope(), stored, urlId, draft);
    return {
      phase: 'found',
      letter: complete(opened.letter),
      options: {
        ...openOptions(owner, stored.id, opened),
        cameFrom: draft?.cameFrom,
        pendingWrites: opened.isRecovered ? draft?.pendingWrites : undefined,
        // Also what is only on this device so far, although it is the stored letter then.
        isUnsaved: opened.isRecovered || Boolean(stored.localEdit),
      },
      isRecovered: opened.isRecovered,
    };
  }
  // Whoever is signed out goes on with the copy that is here, also when nothing in it is unsaved.
  if (!draft || (!draft.pending && owner.access() === 'open')) return { phase: 'missing', ...missing };
  const { cameFrom, basedOn, chosenUnsentId, pendingWrites } = draft;
  return {
    phase: 'found',
    letter: complete(letterOf(draft)),
    options: {
      owner,
      documentId: urlId,
      savedId: urlId,
      cameFrom,
      basedOn,
      chosenUnsentId,
      pendingWrites,
      isUnsaved: Boolean(draft.pending),
    },
    isRecovered: Boolean(draft.pending),
  };
}

/** Told only while the letter is open, except for problems. */
export interface LetterScreen {
  showState: (state: LetterSaveState) => void;
  /** The letter has become this document. */
  showSavedAs: (letter: CoverLetterDetail) => void;
  /** Whether the letter was in the trash when it was last saved. */
  showTrashed: (isTrashed: boolean) => void;
  /** The letter was changed somewhere else: the server's takes its place. */
  reopen: (letter: CoverLetterDetail, options: OpenOptions) => void;
  tellProblem: (session: LetterSession, problem: SaveProblem) => void;
  clearProblem: (session: LetterSession) => void;
}

export function startLetter(
  letter: CoverLetterDetail,
  options: OpenOptions,
  screen: LetterScreen,
  timing: { delayMs?: number; localRetryMs?: number } = {},
): LetterSession {
  const { owner, unsent } = options;
  const requests = createLetterRequests(owner, () => opened.basedOn);
  /** After closing, a draft that is no longer this text was signed out or typed over. */
  const isDraftOurs = () =>
    opened.isOpen ||
    readLetterDraft(owner.scope(), opened.documentId, opened.letter.id)?.updatedAt === opened.letter.updatedAt;

  /** Sends a text and remembers what became of it. */
  const noted = async <R extends StoredDocumentRecord | null>(text: CoverLetterDetail, request: () => Promise<R>) => {
    // Written down before it leaves: the page may not be here for the answer.
    opened.writes.note(text);
    if (isDraftOurs()) keepDraft(opened);
    try {
      const record = await request();
      if (record && !record.localEdit) opened.writes.settle(text, true);
      return record;
    } catch (error) {
      if (error instanceof ApiError) opened.writes.settle(text, false);
      throw error;
    }
  };

  const onConflict = async (id: string): Promise<'resend' | 'stop' | 'fail'> => {
    const docId = resolveMigratedDocumentId(id);
    const stored = await fetchServerDocument(docId).catch(() => null);
    if (!stored || owner.access() !== 'open') return 'fail';
    const server = toCoverLetterDetail(stored);
    if (opened.writes.has(server) || saysTheSame(server, opened.letter)) {
      opened.basedOn = stored.updatedAt;
      return 'resend';
    }
    // With an unknown version the clocks would decide, and this text would win.
    const mine = { ...draftOf(opened), basedOn: opened.basedOn ?? UNKNOWN_SERVER_VERSION };
    const next = openStoredLetter(owner.scope(), stored, id, mine);
    const options = { ...openOptions(owner, stored.id, next), isTrashed: Boolean(stored.deletedAt) };
    if (opened.isOpen) screen.reopen(complete(next.letter), options);
    // Left, and without room for the text: it has to be said.
    else if (next.unsent?.id === '') return 'fail';
    else settleLeft();
    return 'stop';
  };

  const refresh = async (): Promise<void> => {
    const { documentId: id } = opened;
    // An offered text that has only this letter's draft would go with it.
    const isIdle = () =>
      opened.isOpen && !opened.unkept && !opened.saver.hasUnsaved() && !opened.saver.isUnreached() && owner.access() === 'open';
    if (!id || !isIdle() || !hasActiveClientSession()) return;
    const stored = await fetchServerDocument(id).catch(() => null);
    if (!stored || !isIdle() || !(Date.parse(stored.updatedAt) > Date.parse(opened.basedOn ?? ''))) return;
    if (saysTheSame(toCoverLetterDetail(stored), opened.letter)) {
      opened.basedOn = stored.updatedAt;
      screen.showTrashed(Boolean(stored.deletedAt));
      return;
    }
    const next = openStoredLetter(owner.scope(), stored, id, null);
    screen.reopen(complete(next.letter), { ...openOptions(owner, stored.id, next), isTrashed: Boolean(stored.deletedAt) });
  };

  const onSaved = (record: StoredDocumentRecord, { isLatest }: { isLatest: boolean }) => {
    // Not `updatedAt`: that is this device's own time when the save stayed here.
    opened.basedOn = serverUpdatedAtOf(record) ?? undefined;
    if (opened.isOpen) screen.showTrashed(Boolean(record.deletedAt));
    if (opened.chosenUnsentId && !record.localEdit) {
      forgetUnsentLetter(owner.scope(), record.id, opened.chosenUnsentId);
      opened.chosenUnsentId = undefined;
    }
    const isOurs = isDraftOurs();
    if (record.id !== opened.documentId) {
      const { documentId: previousId, letter: previous } = opened;
      opened.documentId = record.id;
      opened.cameFrom = previous.id;
      opened.letter = { ...previous, id: record.id, slug: record.slug, createdAt: record.createdAt };
      if (opened.isOpen) screen.showSavedAs(opened.letter);
      if (isOurs) clearLetterDraft(owner.scope(), previousId, previous.id);
      moveJobPost(owner.scope(), previousId, previous.id, record.id);
      releaseLetter(previous.id);
    }
    if (!isOurs) return;
    storeDraft(opened, {
      pending: !isLatest || Boolean(record.localEdit),
      savedAt: isLatest ? record.updatedAt : undefined,
    });
  };

  /** Nothing of a letter that was left is under way any more. */
  const settleLeft = () => {
    forgetLeft(opened);
    releaseLetter(opened.letter.id);
  };

  const opened: LetterSession = {
    documentId: options.documentId,
    letter,
    cameFrom: options.cameFrom,
    owner,
    basedOn: options.basedOn,
    writes: createLetterWrites(options.pendingWrites, options.server),
    chosenUnsentId: options.chosenUnsentId,
    unkept: unsent?.id === '' ? unsent : undefined,
    isDraftKept: true,
    toldProblem: null,
    isSigningIn: false,
    isOpen: true,
    snackbarIds: [],
    refresh,
    saver: createLetterSaver<CoverLetterDetail, StoredDocumentRecord>({
      documentId: options.savedId,
      wasUnreached: options.isUnsaved,
      ...requests,
      ...timing,
      create: (text) => noted(text, () => requests.create(text)),
      update: (id, text, how) => noted(text, () => requests.update(id, text, how)),
      isLocal: (record) => Boolean(record.localEdit),
      onConflict,
      onSaved,
      onStatus: (status, error) => {
        const problem = status === 'error' ? saveProblemOf(error, owner) : null;
        // The draft says so too: it is all that is left of the text when the editor is gone.
        if (problem && isTabOnly(owner.scope()) && isDraftOurs()) keepDraft(opened);
        if (opened.isOpen) screen.showState(problem ?? (status as Exclude<typeof status, 'error'>));
        else if (status === 'saved' || status === 'local') settleLeft();
        // Its text is in the draft: it may be opened again.
        else if (problem) releaseLetter(opened.letter.id);
        if (status === 'saved' || status === 'local') screen.clearProblem(opened);
        if (problem) screen.tellProblem(opened, problem);
      },
    }),
  };
  if (options.isUnsaved) opened.saver.edit(letter);
  return opened;
}
