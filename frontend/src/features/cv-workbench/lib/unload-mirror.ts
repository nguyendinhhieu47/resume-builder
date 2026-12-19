/**
 * @file unload-mirror.ts
 * @description Decides what the unload path (pagehide, hidden tab, unmount) writes to the local
 * `activeDraft` mirror.
 */

/**
 * The debounced autosave sets the pending mirror only when its 450 ms timer fires, so an edit
 * made just before the tab closes lives only in the current CV. When the CV has unsaved edits
 * the current CV wins; otherwise any pending (not yet written) snapshot is kept. A CV that is
 * not saved to the server yet has no other copy, so skipping this would lose the last edits.
 */
export function selectUnloadMirror<T>(dirty: boolean, pending: T | null, current: T): T | null {
  return dirty ? current : pending;
}
