/** What the builder's frame shows, decided without React. */

import type { SaveErrorKind, SaveStatus } from '../lib/save-outcome';
import type { BuilderViewMode } from '../lib/workbench-url-state';

/** A mode of the rail. The full preview is not one: it covers the tool that was open. */
export type ToolMode = Exclude<BuilderViewMode, 'preview'>;

/** The tool that is open, or that closing the preview goes back to. */
export function toolModeAfter(viewMode: BuilderViewMode, previous: ToolMode): ToolMode {
  return viewMode === 'preview' ? previous : viewMode;
}

export interface SaveStatusView {
  /** The key under `workbench.toolbar.saveStatus`. */
  label: SaveStatus | 'session';
  action: 'retry' | 'signIn' | null;
}

export function saveStatusView(input: {
  saveStatus: SaveStatus;
  saveErrorKind: SaveErrorKind | null;
  /** The conflict banner is open and asks what to do. */
  hasConflict: boolean;
}): SaveStatusView {
  const { saveStatus, saveErrorKind, hasConflict } = input;
  if (saveStatus === 'error' && saveErrorKind === 'session') return { label: 'session', action: 'signIn' };
  const isProblem = saveStatus === 'local' || saveStatus === 'error';
  return { label: saveStatus, action: isProblem && !hasConflict ? 'retry' : null };
}

/** The name the save and event hooks fill in when they do not know who made a change. */
const UNKNOWN_EDITOR = 'MCP Agent';

/** Who changed the CV, or null when that is not known: it may have been another tab. */
export function knownEditor(clientName: string): string | null {
  const name = clientName.trim();
  return name === '' || name === UNKNOWN_EDITOR ? null : name;
}

export function signInHref(documentId: string | undefined): string {
  const target = documentId ? `/cv-builder?id=${encodeURIComponent(documentId)}` : '/dashboard';
  return `/login?redirectTo=${encodeURIComponent(target)}`;
}
