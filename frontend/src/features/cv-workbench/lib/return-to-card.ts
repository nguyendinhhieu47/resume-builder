import { flushSync } from 'react-dom';

/**
 * Closes the details beside the grid and goes back to the card that opened them. The grid gets the
 * details' room back and moves its cards, so where the card is counts only after that.
 */
export function returnToCard(close: () => void, opener: HTMLElement | null): void {
  flushSync(close);
  opener?.focus({ preventScroll: true });
  opener?.closest('li')?.scrollIntoView({ block: 'nearest' });
}
