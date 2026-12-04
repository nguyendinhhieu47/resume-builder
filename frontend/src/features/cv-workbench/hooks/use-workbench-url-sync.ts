'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CvContent } from '@/contracts/cv.contract';
import { isSameSelection, type EditorSelection } from '../lib/editor-selection';
import {
  buildWorkbenchUrl,
  parseWorkbenchUrlState,
  planSelectionTransition,
  planViewModeTransition,
  readNavMarker,
  resolveValidSelection,
  withNavMarker,
  type BuilderViewMode,
  type WorkbenchHistoryAction,
  type WorkbenchUrlParams,
} from '../lib/workbench-url-state';

export interface UseWorkbenchUrlSyncOptions {
  initialUrlParams?: WorkbenchUrlParams;
  activeDocumentId?: string;
  hydrated: boolean;
  cvContent: CvContent;
}

export interface UseWorkbenchUrlSyncReturn {
  viewMode: BuilderViewMode;
  setViewMode: (mode: BuilderViewMode) => void;
  selection: EditorSelection | null;
  setSelection: (selection: EditorSelection | null, opts?: { replace?: boolean }) => void;
}

function applyHistoryAction(action: WorkbenchHistoryAction): void {
  if (typeof window === 'undefined' || action.type === 'none') return;

  if (action.type === 'back') {
    window.history.go(action.delta);
    return;
  }

  const nextState = withNavMarker(window.history.state, action.marker);
  if (action.type === 'push') {
    window.history.pushState(nextState, '', action.url);
    return;
  }

  window.history.replaceState(nextState, '', action.url);
}

/**
 * Synchronizes CV Builder `viewMode` and 2-level editor `selection` with the URL
 * and browser history using shallow History API calls (zero RSC round-trips, zero remounts).
 */
export function useWorkbenchUrlSync({
  initialUrlParams,
  activeDocumentId,
  hydrated,
  cvContent,
}: UseWorkbenchUrlSyncOptions): UseWorkbenchUrlSyncReturn {
  const [viewModeState, setViewModeState] = useState<BuilderViewMode>(
    () => parseWorkbenchUrlState(initialUrlParams).state.viewMode
  );
  const [selectionState, setSelectionState] = useState<EditorSelection | null>(
    () => parseWorkbenchUrlState(initialUrlParams).state.selection
  );

  const selection = useMemo(
    () => (hydrated ? resolveValidSelection(selectionState, cvContent) : selectionState),
    [hydrated, selectionState, cvContent]
  );

  const viewModeRef = useRef<BuilderViewMode>(viewModeState);
  const selectionRef = useRef<EditorSelection | null>(selection);
  const documentIdRef = useRef<string | undefined>(activeDocumentId);

  useEffect(() => {
    viewModeRef.current = viewModeState;
    selectionRef.current = selection;
    documentIdRef.current = activeDocumentId;
  }, [viewModeState, selection, activeDocumentId]);

  // Normalize invalid or non-canonical initial query parameters once on mount.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const parsed = parseWorkbenchUrlState(window.location.search);
    if (!parsed.hadInvalidParams) return;

    const canonicalUrl = buildWorkbenchUrl(window.location, parsed.state, {
      documentId: documentIdRef.current,
    });
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (canonicalUrl !== currentUrl) {
      window.history.replaceState(window.history.state, '', canonicalUrl);
    }
  }, []);

  // Clean stale `?entry=` from the URL once hydrated CV content proves the entry is gone.
  useEffect(() => {
    if (typeof window === 'undefined' || !hydrated) return;
    if (
      viewModeState === 'split' &&
      selectionState?.kind === 'item' &&
      selection?.kind === 'section'
    ) {
      const canonicalUrl = buildWorkbenchUrl(
        window.location,
        { viewMode: 'split', selection },
        { documentId: documentIdRef.current }
      );
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (canonicalUrl !== currentUrl) {
        window.history.replaceState(window.history.state, '', canonicalUrl);
      }
    }
  }, [hydrated, viewModeState, selectionState, selection]);

  // Sync React state when the user navigates via browser Back / Forward.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = () => {
      const parsed = parseWorkbenchUrlState(window.location.search);
      viewModeRef.current = parsed.state.viewMode;
      setViewModeState(parsed.state.viewMode);

      if (parsed.state.viewMode === 'split') {
        selectionRef.current = parsed.state.selection;
        setSelectionState(parsed.state.selection);
      } else if (parsed.state.selection !== null) {
        selectionRef.current = parsed.state.selection;
        setSelectionState(parsed.state.selection);
      }

      const params = new URLSearchParams(window.location.search);
      const needsDocId = Boolean(documentIdRef.current) && !params.get('id');
      if (needsDocId || parsed.hadInvalidParams) {
        const canonicalUrl = buildWorkbenchUrl(window.location, parsed.state, {
          documentId: documentIdRef.current,
        });
        const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (canonicalUrl !== currentUrl) {
          window.history.replaceState(window.history.state, '', canonicalUrl);
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const setViewMode = useCallback((nextMode: BuilderViewMode) => {
    const currentMode = viewModeRef.current;
    if (currentMode === nextMode) return;

    viewModeRef.current = nextMode;
    setViewModeState(nextMode);

    if (typeof window === 'undefined') return;
    const action = planViewModeTransition({
      currentMode,
      nextMode,
      currentSelection: selectionRef.current,
      currentMarker: readNavMarker(window.history.state),
      location: window.location,
      documentId: documentIdRef.current,
    });
    applyHistoryAction(action);
  }, []);

  const setSelection = useCallback(
    (nextSelection: EditorSelection | null, opts?: { replace?: boolean }) => {
      const currentSelection = selectionRef.current;
      if (isSameSelection(currentSelection, nextSelection)) return;
      const currentMode = viewModeRef.current;

      selectionRef.current = nextSelection;
      setSelectionState(nextSelection);

      if (typeof window === 'undefined') return;
      const action = planSelectionTransition({
        viewMode: currentMode,
        currentSelection,
        nextSelection,
        currentMarker: readNavMarker(window.history.state),
        location: window.location,
        documentId: documentIdRef.current,
        forceReplace: opts?.replace,
      });
      applyHistoryAction(action);
    },
    []
  );

  return {
    viewMode: viewModeState,
    setViewMode,
    selection,
    setSelection,
  };
}
