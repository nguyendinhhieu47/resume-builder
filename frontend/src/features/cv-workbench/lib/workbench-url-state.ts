import type { CvContent } from '@/contracts/cv.contract';
import {
  getEntrySummaries,
  isSameSelection,
  type EditorSelection,
  type ListSectionId,
} from './editor-selection.ts';

export type BuilderViewMode = 'split' | 'templates' | 'design' | 'ai' | 'preview' | 'ats';

export const WORKBENCH_VIEW_MODES: readonly BuilderViewMode[] = [
  'split',
  'templates',
  'design',
  'ai',
  'preview',
  'ats',
];

export const LIST_SECTION_IDS: readonly ListSectionId[] = [
  'profiles',
  'experience',
  'education',
  'skills',
  'projects',
  'languages',
  'awards',
  'certifications',
  'interests',
  'volunteer',
  'references',
];

export interface WorkbenchUrlParams {
  tab?: string;
  section?: string;
  entry?: string;
}

export interface WorkbenchUrlState {
  viewMode: BuilderViewMode;
  selection: EditorSelection | null;
}

export type WorkbenchNavMarker =
  | { kind: 'spoke'; fromSplit: boolean }
  | { kind: 'drill'; depth: 1 | 2; stepsToOverview: number; parentSteps: 0 | 1 };

export type WorkbenchHistoryAction =
  | { type: 'none' }
  | { type: 'back'; delta: number }
  | { type: 'push'; url: string; marker: WorkbenchNavMarker }
  | { type: 'replace'; url: string; marker: WorkbenchNavMarker | null };

const NAV_MARKER_KEY = '__ezcvNav';

function isBuilderViewMode(value: string): value is BuilderViewMode {
  return (WORKBENCH_VIEW_MODES as readonly string[]).includes(value);
}

function isListSectionId(value: string): value is ListSectionId {
  return (LIST_SECTION_IDS as readonly string[]).includes(value);
}

function toRawParams(
  input: string | URLSearchParams | WorkbenchUrlParams | undefined
): WorkbenchUrlParams {
  if (!input) return {};
  if (typeof input === 'string' || input instanceof URLSearchParams) {
    const sp = typeof input === 'string' ? new URLSearchParams(input) : input;
    return {
      tab: sp.get('tab') ?? undefined,
      section: sp.get('section') ?? undefined,
      entry: sp.get('entry') ?? undefined,
    };
  }
  return input;
}

/**
 * Parses URL search parameters into canonical `{ viewMode, selection }` state,
 * flagging whether the raw URL contained invalid, unknown, or non-canonical values.
 */
export function parseWorkbenchUrlState(
  input: string | URLSearchParams | WorkbenchUrlParams | undefined
): { state: WorkbenchUrlState; hadInvalidParams: boolean } {
  const raw = toRawParams(input);
  let hadInvalidParams = false;

  let viewMode: BuilderViewMode = 'split';
  if (raw.tab !== undefined) {
    if (raw.tab === '' || raw.tab === 'split') {
      hadInvalidParams = true;
    } else if (isBuilderViewMode(raw.tab)) {
      viewMode = raw.tab;
    } else {
      hadInvalidParams = true;
    }
  }

  let selection: EditorSelection | null = null;
  if (raw.section !== undefined && raw.section !== '') {
    if (raw.section === 'header') {
      selection = { kind: 'header' };
      if (raw.entry !== undefined) {
        hadInvalidParams = true;
      }
    } else if (isListSectionId(raw.section)) {
      if (raw.entry !== undefined && raw.entry !== '') {
        selection = { kind: 'item', sectionId: raw.section, itemId: raw.entry };
      } else {
        selection = { kind: 'section', sectionId: raw.section };
        if (raw.entry === '') {
          hadInvalidParams = true;
        }
      }
    } else {
      hadInvalidParams = true;
    }
  } else {
    if (raw.section === '') {
      hadInvalidParams = true;
    }
    if (raw.entry !== undefined) {
      hadInvalidParams = true;
    }
  }

  if (viewMode !== 'split' && (raw.section !== undefined || raw.entry !== undefined)) {
    hadInvalidParams = true;
  }

  return {
    state: { viewMode, selection },
    hadInvalidParams,
  };
}

/**
 * Builds the canonical URL for a given `{ viewMode, selection }`, preserving unrelated
 * query parameters (`id`, `template`, etc.) and URL hash while omitting defaults.
 */
export function buildWorkbenchUrl(
  location: { pathname: string; search: string; hash?: string },
  state: WorkbenchUrlState,
  opts?: { documentId?: string }
): string {
  const params = new URLSearchParams(location.search);
  if (opts?.documentId && !params.get('id')) {
    params.set('id', opts.documentId);
  }

  if (state.viewMode === 'split') {
    params.delete('tab');
    if (!state.selection) {
      params.delete('section');
      params.delete('entry');
    } else if (state.selection.kind === 'header') {
      params.set('section', 'header');
      params.delete('entry');
    } else if (state.selection.kind === 'section') {
      params.set('section', state.selection.sectionId);
      params.delete('entry');
    } else {
      params.set('section', state.selection.sectionId);
      params.set('entry', state.selection.itemId);
    }
  } else {
    params.set('tab', state.viewMode);
    params.delete('section');
    params.delete('entry');
  }

  const qs = params.toString();
  return `${location.pathname}${qs ? `?${qs}` : ''}${location.hash ?? ''}`;
}

/**
 * Falls back from a deleted/missing item selection to its parent section list.
 */
export function resolveValidSelection(
  selection: EditorSelection | null,
  content: CvContent
): EditorSelection | null {
  if (selection?.kind !== 'item') return selection;
  const exists = getEntrySummaries(content, selection.sectionId).some(
    (entry) => entry.id === selection.itemId
  );
  return exists ? selection : { kind: 'section', sectionId: selection.sectionId };
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Reads EzCV's navigation marker from `window.history.state` if present and valid.
 */
export function readNavMarker(historyState: unknown): WorkbenchNavMarker | null {
  if (!isObjectRecord(historyState)) return null;
  const raw = historyState[NAV_MARKER_KEY];
  if (!isObjectRecord(raw)) return null;

  if (raw.kind === 'spoke' && typeof raw.fromSplit === 'boolean') {
    return { kind: 'spoke', fromSplit: raw.fromSplit };
  }
  if (
    raw.kind === 'drill' &&
    (raw.depth === 1 || raw.depth === 2) &&
    typeof raw.stepsToOverview === 'number' &&
    (raw.parentSteps === 0 || raw.parentSteps === 1)
  ) {
    return {
      kind: 'drill',
      depth: raw.depth,
      stepsToOverview: raw.stepsToOverview,
      parentSteps: raw.parentSteps,
    };
  }
  return null;
}

/**
 * Returns a shallow clone of `historyState` with `__ezcvNav` set or removed,
 * preserving all Next.js App Router internal history keys (`__NA`, `_N`, etc.).
 */
export function withNavMarker(
  historyState: unknown,
  marker: WorkbenchNavMarker | null
): Record<string, unknown> {
  const base = isObjectRecord(historyState) ? { ...historyState } : {};
  if (marker === null) {
    delete base[NAV_MARKER_KEY];
  } else {
    base[NAV_MARKER_KEY] = marker;
  }
  return base;
}

/**
 * Plans Hub & Spoke browser history transitions for Toolbar mode switches:
 * - `split` -> spoke: push once with `{ kind: 'spoke', fromSplit: true }`
 * - spoke -> spoke: replace preserving `fromSplit`
 * - spoke -> `split`: `history.go(-1)` if `fromSplit`, otherwise replace
 */
export function planViewModeTransition(params: {
  currentMode: BuilderViewMode;
  nextMode: BuilderViewMode;
  currentSelection: EditorSelection | null;
  currentMarker: WorkbenchNavMarker | null;
  location: { pathname: string; search: string; hash?: string };
  documentId?: string;
}): WorkbenchHistoryAction {
  const { currentMode, nextMode, currentSelection, currentMarker, location, documentId } = params;
  if (currentMode === nextMode) return { type: 'none' };

  const url = buildWorkbenchUrl(
    location,
    { viewMode: nextMode, selection: currentSelection },
    { documentId }
  );

  if (currentMode === 'split' && nextMode !== 'split') {
    return {
      type: 'push',
      url,
      marker: { kind: 'spoke', fromSplit: true },
    };
  }

  if (currentMode !== 'split' && nextMode !== 'split') {
    return {
      type: 'replace',
      url,
      marker: {
        kind: 'spoke',
        fromSplit: currentMarker?.kind === 'spoke' ? currentMarker.fromSplit : false,
      },
    };
  }

  // Spoke -> split
  if (currentMarker?.kind === 'spoke' && currentMarker.fromSplit) {
    return { type: 'back', delta: -1 };
  }

  return {
    type: 'replace',
    url,
    marker: null,
  };
}

function getSelectionDepth(selection: EditorSelection | null): 0 | 1 | 2 {
  if (!selection) return 0;
  if (selection.kind === 'item') return 2;
  return 1;
}

/**
 * Plans 2-level Editor drill-down browser history transitions while in `split` mode.
 */
export function planSelectionTransition(params: {
  viewMode: BuilderViewMode;
  currentSelection: EditorSelection | null;
  nextSelection: EditorSelection | null;
  currentMarker: WorkbenchNavMarker | null;
  location: { pathname: string; search: string; hash?: string };
  documentId?: string;
  forceReplace?: boolean;
}): WorkbenchHistoryAction {
  const {
    viewMode,
    currentSelection,
    nextSelection,
    currentMarker,
    location,
    documentId,
    forceReplace,
  } = params;

  if (viewMode !== 'split' || isSameSelection(currentSelection, nextSelection)) {
    return { type: 'none' };
  }

  const url = buildWorkbenchUrl(
    location,
    { viewMode: 'split', selection: nextSelection },
    { documentId }
  );

  const prevDepth = getSelectionDepth(currentSelection);
  const nextDepth = getSelectionDepth(nextSelection);
  const prevSteps = currentMarker?.kind === 'drill' ? currentMarker.stepsToOverview : 0;
  const prevParentSteps = currentMarker?.kind === 'drill' ? currentMarker.parentSteps : 0;

  if (forceReplace) {
    return {
      type: 'replace',
      url,
      marker:
        nextDepth === 0
          ? null
          : currentMarker?.kind === 'drill'
            ? { ...currentMarker, depth: nextDepth }
            : null,
    };
  }

  // Returning to Overview (depth 0)
  if (nextDepth === 0) {
    if (prevSteps > 0) {
      return { type: 'back', delta: -prevSteps };
    }
    return { type: 'replace', url, marker: null };
  }

  // Overview -> Section / Header (0 -> 1)
  if (prevDepth === 0 && nextDepth === 1) {
    return {
      type: 'push',
      url,
      marker: { kind: 'drill', depth: 1, stepsToOverview: 1, parentSteps: 1 },
    };
  }

  // Overview -> Item direct PDF click (0 -> 2)
  if (prevDepth === 0 && nextDepth === 2) {
    return {
      type: 'push',
      url,
      marker: { kind: 'drill', depth: 2, stepsToOverview: 1, parentSteps: 0 },
    };
  }

  // Section -> Item (1 -> 2)
  if (prevDepth === 1 && nextDepth === 2) {
    const sameSection =
      currentSelection?.kind === 'section' &&
      nextSelection?.kind === 'item' &&
      currentSelection.sectionId === nextSelection.sectionId;

    if (sameSection) {
      return {
        type: 'push',
        url,
        marker: {
          kind: 'drill',
          depth: 2,
          // Without steps the section came from a link, and there is no overview behind it.
          stepsToOverview: prevSteps > 0 ? prevSteps + 1 : 0,
          parentSteps: 1,
        },
      };
    }

    return {
      type: 'replace',
      url,
      marker:
        prevSteps > 0
          ? { kind: 'drill', depth: 2, stepsToOverview: prevSteps, parentSteps: 0 }
          : null,
    };
  }

  // Item -> Section (2 -> 1)
  if (prevDepth === 2 && nextDepth === 1) {
    const sameSection =
      currentSelection?.kind === 'item' &&
      nextSelection?.kind === 'section' &&
      currentSelection.sectionId === nextSelection.sectionId;

    if (sameSection && prevParentSteps === 1) {
      return { type: 'back', delta: -1 };
    }

    return {
      type: 'replace',
      url,
      marker:
        prevSteps > 0
          ? {
              kind: 'drill',
              depth: 1,
              stepsToOverview: prevSteps,
              parentSteps: prevSteps === 1 ? 1 : 0,
            }
          : null,
    };
  }

  // Lateral switch at same depth (1 -> 1 or 2 -> 2)
  const sameSection =
    currentSelection?.kind === 'item' &&
    nextSelection?.kind === 'item' &&
    currentSelection.sectionId === nextSelection.sectionId;
  // Without steps to the overview, an entry can still have its section behind it.
  const hasWayBack = prevSteps > 0 || (sameSection && prevParentSteps > 0);

  return {
    type: 'replace',
    url,
    marker:
      hasWayBack
        ? {
            kind: 'drill',
            depth: nextDepth,
            stepsToOverview: prevSteps,
            parentSteps:
              nextDepth === 2
                ? sameSection
                  ? prevParentSteps
                  : 0
                : prevSteps === 1
                  ? 1
                  : 0,
          }
        : null,
  };
}
