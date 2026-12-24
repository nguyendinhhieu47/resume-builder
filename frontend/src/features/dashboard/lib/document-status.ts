import type { StoredDocumentRecord } from '@/lib/workspace/types';
import { atsScoreStatus, type StatusRole } from '../../../lib/status-role.ts';

export type DocumentStatus =
  | { kind: 'letter'; role: 'letter' }
  | { kind: 'unscored'; role: 'neutral' }
  | { kind: 'ready' | 'needsWork'; role: StatusRole; score: number };

/**
 * What a document's colour and badge say. The server keeps NULL until the builder saves a score, so
 * 0 is a real, low one.
 */
export function documentStatus(doc: Pick<StoredDocumentRecord, 'docType' | 'atsScore'>): DocumentStatus {
  if (doc.docType === 'cover_letter') return { kind: 'letter', role: 'letter' };
  if (typeof doc.atsScore !== 'number') return { kind: 'unscored', role: 'neutral' };
  const role = atsScoreStatus(doc.atsScore);
  return { kind: role === 'success' ? 'ready' : 'needsWork', role, score: doc.atsScore };
}
