/**
 * @file pack-choice.ts
 * @description Which pack is chosen in the list, and which one gives the most for the money.
 */

import type { Pack } from '../../../contracts/billing.contract.ts';

/**
 * The first of `wanted` that is for sale, else the pack in the middle. A pack can go off sale while
 * the page is open.
 */
export function chosenPack(packs: readonly Pack[], wanted: ReadonlyArray<string | null>): Pack | null {
  for (const id of wanted) {
    const pack = packs.find((candidate) => candidate.id === id);
    if (pack) return pack;
  }
  return packs[Math.floor((packs.length - 1) / 2)] ?? null;
}

/** The pack with the lowest price per credit, or null when no single one has it. */
export function bestValue(packs: readonly Pack[]): string | null {
  const prices = packs.map((pack) => pack.priceVnd / pack.credits);
  const lowest = Math.min(...prices);
  const best = packs.filter((_, index) => prices[index] === lowest);
  return packs.length > 1 && best.length === 1 ? best[0].id : null;
}
