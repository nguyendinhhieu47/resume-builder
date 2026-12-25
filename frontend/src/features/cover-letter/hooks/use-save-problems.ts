'use client';

/** Tells why a letter is not saved, while it is open and after it was left, and what to do. */

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';

import { downloadCoverLetterPdf, exportCoverLetterWord } from '../lib/export-cover-letter';
import { restoreLetterDraft } from '../lib/letter-draft-store';
import type { SaveProblem } from '../lib/letter-requests';
import { isSameLetter, keepDraft, letterHref, signInHref, type LetterSession } from '../lib/letter-session';

const PROBLEM_KEYS = {
  'signed-out': 'saveErrorSession',
  'other-account': 'saveErrorAccount',
  discarded: 'saveErrorDiscarded',
  quota: 'saveErrorQuota',
  failed: 'saveErrorOther',
} as const;

// Outside the hook: a letter that was left can still fail when the page is another one.
let openLetter: LetterSession | null = null;
/** Letters that were left unsaved, with a message on the screen. */
const leftUnsaved = new Set<LetterSession>();

/** Call when a letter opens or closes. A message about its earlier session is out of date then. */
export function setOpenLetter(letter: LetterSession | null): void {
  openLetter = letter;
  if (!letter) return;
  for (const left of leftUnsaved) {
    if (isSameLetter(left, letter)) clearProblem(left);
  }
}

export function clearProblem(of: LetterSession): void {
  of.toldProblem = null;
  if (of.problemId) snackbars.close(of.problemId);
  leftUnsaved.delete(of);
}

/** A file of the letter for someone whose text cannot be saved. */
function download({ letter }: LetterSession): void {
  // The PDF engine may have to be fetched first; the Word file never does.
  downloadCoverLetterPdf(letter).catch(() => exportCoverLetterWord(letter));
}

/** The document to go to, with the unsaved text in this browser. */
function secureText(of: LetterSession): string | undefined {
  if (of.isOpen) {
    keepDraft(of);
    return of.documentId;
  }
  // The page someone left for may have cleared this browser on the same ended session.
  return restoreLetterDraft(of.owner.scope(), of.letter, of.documentId, of.basedOn);
}

/** The browser does not hold the text for this person, whatever became of the draft. */
const isAway = (problem: SaveProblem) => problem === 'other-account' || problem === 'discarded';

export function useSaveProblems() {
  const router = useRouter();
  const t = useTranslations('workspace.coverLetter');

  return useMemo(() => {
    /** To the sign-in page and back to this letter. */
    const signIn = (from: LetterSession) => {
      from.isSigningIn = true;
      router.push(signInHref(secureText(from)));
    };

    const actionFor = (from: LetterSession, problem: SaveProblem) => {
      const byDownload = { actionLabel: t('downloadPdf'), onAction: () => download(from) };
      if (!from.isDraftKept || isAway(problem)) return byDownload;
      if (problem === 'signed-out') return { actionLabel: t('signIn'), onAction: () => signIn(from) };
      if (!from.isOpen) {
        return { actionLabel: t('openLetter'), onAction: () => router.push(letterHref(secureText(from))) };
      }
      return problem === 'quota' ? byDownload : null;
    };

    /** Says it once. */
    const tell = (from: LetterSession, problem: SaveProblem) => {
      // Opened again meanwhile, it saves the same draft and speaks for itself.
      const isOpenAgain = openLetter !== null && openLetter !== from && isSameLetter(openLetter, from);
      if (from.toldProblem === problem || from.isSigningIn || isOpenAgain) return;
      clearProblem(from);
      from.toldProblem = problem;
      from.problemId = snackbars.add({
        text: t(from.isDraftKept || isAway(problem) ? PROBLEM_KEYS[problem] : 'saveErrorNotKept'),
        closeLabel: t('close'),
        ...actionFor(from, problem),
      });
      if (from.isOpen) from.snackbarIds.push(from.problemId);
      else leftUnsaved.add(from);
    };

    return { signIn, download, tell };
  }, [router, t]);
}
