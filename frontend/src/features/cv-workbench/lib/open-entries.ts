import type { EditorSelection } from './editor-selection.ts';

/** Which entries of a section show their form: the ones the user opened, and the selected one. */
export interface OpenEntries {
  expanded: ReadonlySet<string>;
  selectedId: string | null;
}

export function isEntryOpen({ expanded, selectedId }: OpenEntries, id: string): boolean {
  return expanded.has(id) || selectedId === id;
}

/** The selection moves to an entry that is open; nothing closes under the user's hands. */
export function focusEntry({ expanded, selectedId }: OpenEntries, id: string): OpenEntries {
  const next = new Set(expanded).add(id);
  if (selectedId) next.add(selectedId);
  return { expanded: next, selectedId: id };
}

export function toggleEntry(open: OpenEntries, id: string): OpenEntries {
  if (!isEntryOpen(open, id)) return focusEntry(open, id);
  const expanded = new Set(open.expanded);
  expanded.delete(id);
  return { expanded, selectedId: open.selectedId === id ? null : open.selectedId };
}

const sectionOf = (selection: EditorSelection | null) =>
  !selection || selection.kind === 'header' ? null : selection.sectionId;

/** After the browser's Back or Forward: the entry it left closes; another section starts closed. */
export function entriesAfterBack(
  expanded: ReadonlySet<string>,
  left: EditorSelection | null,
  now: EditorSelection | null,
): ReadonlySet<string> {
  if (sectionOf(left) !== sectionOf(now)) return new Set();
  if (left?.kind !== 'item') return expanded;
  const next = new Set(expanded);
  next.delete(left.itemId);
  return next;
}
