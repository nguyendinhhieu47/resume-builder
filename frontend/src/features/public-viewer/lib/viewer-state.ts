/**
 * @file viewer-state.ts
 * @description Which screen the public viewer shows after a load.
 */

import { withWholeContent } from '../../../lib/workspace/seed-data.ts';
import type { StoredDocumentRecord } from '../../../lib/workspace/types.ts';
import {
  gateErrorKey,
  loadFailureKind,
  localCopyFor,
  lockedTitle,
  retryMessageKey,
} from './load-failure.ts';

export type DocumentKind = 'resume' | 'letter';

export type PublicViewerState =
  | { status: 'loading' }
  | { status: 'ready'; kind: DocumentKind; doc: StoredDocumentRecord; focusTitle: boolean }
  | { status: 'locked'; title: string; error?: ReturnType<typeof gateErrorKey>; attempt: number }
  | { status: 'network'; message: ReturnType<typeof retryMessageKey>; attempt: number }
  | { status: 'not-found' }
  | { status: 'unreadable' };

export type LoadOutcome = { doc: StoredDocumentRecord } | { error: unknown };

export interface LoadRequest {
  username: string;
  slug: string;
  withPassword: boolean;
  localDocs: readonly StoredDocumentRecord[];
  signedInAs?: string;
}

/** Null when the content is not there: nothing else may be shown in its place. */
export function openableKind(doc: StoredDocumentRecord): DocumentKind | null {
  const content = (doc.content ?? {}) as { personalInfo?: unknown; sender?: unknown; paragraphs?: unknown };
  if (doc.docType === 'resume') return content.personalInfo ? 'resume' : null;
  if (doc.docType === 'cover_letter') {
    return content.sender && Array.isArray(content.paragraphs) ? 'letter' : null;
  }
  return null;
}

export function afterLoad(
  prev: PublicViewerState,
  outcome: LoadOutcome,
  { username, slug, withPassword, localDocs, signedInAs }: LoadRequest
): PublicViewerState {
  const show = (doc: StoredDocumentRecord): PublicViewerState => {
    const kind = openableKind(doc);
    return kind
      ? { status: 'ready', kind, doc: withWholeContent(doc), focusTitle: prev.status !== 'loading' }
      : { status: 'unreadable' };
  };
  if ('doc' in outcome) return show(outcome.doc);

  const { error } = outcome;
  const failure = loadFailureKind(error);
  if (!withPassword && failure !== 'password') {
    const local = localCopyFor(localDocs, slug, username, signedInAs);
    if (local) return show(local);
  }
  if (failure === 'not-found') return { status: 'not-found' };
  if (prev.status === 'locked' && withPassword) {
    return { ...prev, error: gateErrorKey(error), attempt: prev.attempt + 1 };
  }
  if (failure === 'password') return { status: 'locked', title: lockedTitle(error, slug), attempt: 0 };
  return {
    status: 'network',
    message: retryMessageKey(error),
    attempt: prev.status === 'network' ? prev.attempt + 1 : 0,
  };
}

/**
 * Like afterLoad, but a link that has moved is followed first: before a copy on this device or a
 * password gate can stand in for it. `null` leaves the screen as it is while the page moves.
 */
export function screenAfterLoad(
  prev: PublicViewerState,
  outcome: LoadOutcome,
  request: LoadRequest,
  follow: (error: unknown) => boolean
): PublicViewerState | null {
  if ('error' in outcome && follow(outcome.error)) return null;
  return afterLoad(prev, outcome, request);
}
