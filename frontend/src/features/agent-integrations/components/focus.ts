/**
 * A ref for what replaces the control that had focus. Its identity never changes, so it focuses
 * only when it is first attached.
 */
export function focusOnAttach(node: HTMLElement | null) {
  node?.focus();
}
