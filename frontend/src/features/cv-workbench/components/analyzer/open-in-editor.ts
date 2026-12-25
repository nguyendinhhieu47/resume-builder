import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import type { EditorSelection } from '../../lib/editor-selection';
import { readNavMarker } from '../../lib/workbench-url-state';

/**
 * Leaves for the editor with a section open. When the panel was opened from the editor, returning
 * is a step back in the browser's history, which restores the section open before; ours comes after.
 */
export function openInEditor(
  { setViewMode, setSelection }: Pick<UseCvBuilderReturn, 'setViewMode' | 'setSelection'>,
  selection: EditorSelection,
) {
  const marker = readNavMarker(window.history.state);
  const goesBack = marker?.kind === 'spoke' && marker.fromSplit;
  if (goesBack) window.addEventListener('popstate', () => setSelection(selection), { once: true });
  setViewMode('split');
  if (!goesBack) setSelection(selection);
}
