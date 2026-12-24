/**
 * @file version-store.ts
 * @description Saved versions of one CV, kept in the browser under a key per document.
 */

import type { CvVersionSnapshot } from '@/contracts/cv.contract';
import {
  MAX_VERSION_SNAPSHOTS,
  WORKSPACE_KEYS,
  documentScopedKey,
  readScopedJson,
  writeScopedJson,
} from '../../../lib/workspace/storage.ts';

export { MAX_VERSION_SNAPSHOTS };

function isVersionSnapshot(value: unknown): value is CvVersionSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<CvVersionSnapshot>;
  return (
    typeof v.id === 'string' &&
    typeof v.label === 'string' &&
    typeof v.templateId === 'string' &&
    typeof v.createdAt === 'string' &&
    Boolean(v.content?.personalInfo)
  );
}

function readList(baseKey: string): CvVersionSnapshot[] {
  const parsed = readScopedJson<unknown>(baseKey, null);
  return Array.isArray(parsed) ? parsed.filter(isVersionSnapshot) : [];
}

const versionsKey = (docId: string) => documentScopedKey(WORKSPACE_KEYS.documentVersions, docId);

/** Newest first. */
export function loadVersions(docId: string): CvVersionSnapshot[] {
  return readList(versionsKey(docId));
}

/**
 * Snapshots from before versions belonged to a CV. Nobody knows which CV they came from, so they
 * are only read, never rewritten, moved or deleted.
 */
export function loadLegacyVersions(): CvVersionSnapshot[] {
  return readList(WORKSPACE_KEYS.versions);
}

/** Returns false, and leaves the stored list as it was, when the browser could not store it. */
export function addVersionSnapshot(docId: string, snapshot: CvVersionSnapshot): boolean {
  const next = [snapshot, ...loadVersions(docId)].slice(0, MAX_VERSION_SNAPSHOTS);
  return writeScopedJson(versionsKey(docId), next);
}
