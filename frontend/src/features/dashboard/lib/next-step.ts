import type { StoredDocumentRecord } from '@/lib/workspace/types';
import { documentStatus } from './document-status.ts';

export type NextStep =
  | { kind: 'improve'; doc: StoredDocumentRecord; ready: number; needsWork: number }
  | { kind: 'score'; doc: StoredDocumentRecord; ready: number }
  | { kind: 'apply'; ready: number }
  /** There are no résumés. */
  | { kind: 'none' };

const score = (doc: StoredDocumentRecord) => doc.atsScore ?? 0;

function newestFirst(a: StoredDocumentRecord, b: StoredDocumentRecord): number {
  return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
}

/** The one thing to do next: finish the résumé closest to ready, else score one, else apply. */
export function pickNextStep(docs: StoredDocumentRecord[]): NextStep {
  const of = (kind: ReturnType<typeof documentStatus>['kind']) =>
    docs.filter((doc) => documentStatus(doc).kind === kind);
  const ready = of('ready').length;
  const needsWork = of('needsWork').sort((a, b) => score(b) - score(a) || newestFirst(a, b));
  const unscored = of('unscored').sort(newestFirst);

  if (needsWork.length > 0) return { kind: 'improve', doc: needsWork[0], ready, needsWork: needsWork.length };
  if (unscored.length > 0) return { kind: 'score', doc: unscored[0], ready };
  if (ready > 0) return { kind: 'apply', ready };
  return { kind: 'none' };
}
