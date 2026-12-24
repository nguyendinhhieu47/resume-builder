'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CvDetail, CvVersionSnapshot } from '@/contracts/cv.contract';
import { registerWorkspaceCleanupHook } from '@/lib/workspace-store';
import { addVersionSnapshot, loadLegacyVersions, loadVersions } from '../lib/version-store';

export interface UseCvVersionsReturn {
  versions: CvVersionSnapshot[];
  legacyVersions: CvVersionSnapshot[];
  /** Lists the versions of this CV, also after it got another id. */
  openVersions: (docId: string) => void;
  /** Returns false when the browser could not store the version. */
  addVersion: (cv: CvDetail, label?: string) => boolean;
}

/** Saved versions of the open CV, plus the ones from before versions belonged to a CV. */
export function useCvVersions(): UseCvVersionsReturn {
  const [versions, setVersions] = useState<CvVersionSnapshot[]>([]);
  const [legacyVersions, setLegacyVersions] = useState<CvVersionSnapshot[]>([]);
  const docIdRef = useRef<string | null>(null);

  const openVersions = useCallback((docId: string) => {
    docIdRef.current = docId;
    setVersions(loadVersions(docId));
    setLegacyVersions(loadLegacyVersions());
  }, []);

  const addVersion = useCallback((cv: CvDetail, label?: string) => {
    const docId = docIdRef.current;
    if (docId === null) return false;
    const stored = addVersionSnapshot(docId, {
      id: crypto.randomUUID(),
      label: label?.trim() || `Snapshot ${new Date().toLocaleTimeString()}`,
      templateId: cv.templateId,
      designConfig: cv.designConfig,
      content: structuredClone(cv.content),
      createdAt: new Date().toISOString(),
    });
    if (stored) setVersions(loadVersions(docId));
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
