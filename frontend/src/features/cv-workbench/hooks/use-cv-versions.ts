'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CvDetail, CvVersionSnapshot } from '@/contracts/cv.contract';
import { registerWorkspaceCleanupHook } from '@/lib/workspace-store';
import type { WorkOwner } from '@/lib/workspace/work-owner';
import { addVersionSnapshot, loadLegacyVersions, loadVersions } from '../lib/version-store';

export interface UseCvVersionsReturn {
  versions: CvVersionSnapshot[];
  legacyVersions: CvVersionSnapshot[];
  /** Lists the versions its owner has of this CV, also after it got another id. */
  openVersions: (docId: string, owner: WorkOwner) => void;
  /** Returns false when the browser could not store the version. */
  addVersion: (cv: CvDetail, label?: string) => boolean;
}

/** Saved versions of the open CV, plus the ones from before versions belonged to a CV. */
export function useCvVersions(): UseCvVersionsReturn {
  const [versions, setVersions] = useState<CvVersionSnapshot[]>([]);
  const [legacyVersions, setLegacyVersions] = useState<CvVersionSnapshot[]>([]);
  const openRef = useRef<{ docId: string; owner: WorkOwner } | null>(null);

  const openVersions = useCallback((docId: string, owner: WorkOwner) => {
    openRef.current = { docId, owner };
    setVersions(loadVersions(docId, owner.scope()));
    setLegacyVersions(loadLegacyVersions(owner.scope()));
  }, []);

  const addVersion = useCallback((cv: CvDetail, label?: string) => {
    if (openRef.current === null) return false;
    const { docId, owner } = openRef.current;
    const snapshot: CvVersionSnapshot = {
      id: crypto.randomUUID(),
      label: label?.trim() || `Snapshot ${new Date().toLocaleTimeString()}`,
      templateId: cv.templateId,
      designConfig: cv.designConfig,
      content: structuredClone(cv.content),
      createdAt: new Date().toISOString(),
    };
    const stored = addVersionSnapshot(docId, snapshot, owner.scope());
    if (stored) setVersions(loadVersions(docId, owner.scope()));
    return stored;
  }, []);

  useEffect(
    () =>
      registerWorkspaceCleanupHook(() => {
        setVersions([]);
        setLegacyVersions([]);
      }),
    []
  );

  return { versions, legacyVersions, openVersions, addVersion };
}
