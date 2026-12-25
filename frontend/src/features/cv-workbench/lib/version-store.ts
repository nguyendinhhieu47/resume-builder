/**
 * @file version-store.ts
 * @description Saved versions of one CV, kept in the browser under a key per document.
 */

import type { CvVersionSnapshot } from '@/contracts/cv.contract';
import { completeCvContent } from '../../../lib/workspace/complete-content.ts';
import {
  MAX_VERSION_SNAPSHOTS,
  WORKSPACE_KEYS,
  documentScopedKey,
  getWorkspaceScope,
  type WorkspaceScope,
} from '../../../lib/workspace/storage.ts';
import { readScopeJson, writeScopeRaw } from '../../../lib/workspace/scope-storage.ts';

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

function readList(baseKey: string, scope: WorkspaceScope): CvVersionSnapshot[] {
  const parsed = readScopeJson<unknown>(scope, baseKey, null);
  const versions = Array.isArray(parsed) ? parsed.filter(isVersionSnapshot) : [];
  // One can be brought back, so it has to be whole like a CV that is opened.
  return versions.map((version) => ({ ...version, content: completeCvContent(version.content) }));
}

const versionsKey = (docId: string) => documentScopedKey(WORKSPACE_KEYS.documentVersions, docId);

/** Newest first. `scope` is the part of the browser's data of whoever opened the CV. */
export function loadVersions(docId: string, scope = getWorkspaceScope()): CvVersionSnapshot[] {
  return readList(versionsKey(docId), scope);
}

/**
 * Snapshots from before versions belonged to a CV. Nobody knows which CV they came from, so they
 * are only read, never rewritten, moved or deleted.
 */
export function loadLegacyVersions(scope = getWorkspaceScope()): CvVersionSnapshot[] {
  return readList(WORKSPACE_KEYS.versions, scope);
}

/** Returns false, and leaves the stored list as it was, when the browser could not store it. */
export function addVersionSnapshot(
  docId: string,
  snapshot: CvVersionSnapshot,
  scope = getWorkspaceScope()
): boolean {
  const next = [snapshot, ...loadVersions(docId, scope)].slice(0, MAX_VERSION_SNAPSHOTS);
  return writeScopeRaw(scope, versionsKey(docId), JSON.stringify(next));
}
