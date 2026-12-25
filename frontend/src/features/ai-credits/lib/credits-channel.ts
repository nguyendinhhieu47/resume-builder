/**
 * @file credits-channel.ts
 * @description Tells the other tabs of this browser about a balance that was read here.
 */

import { CreditsOverviewSchema, type CreditsOverview } from '../../../contracts/billing.contract.ts';

const CHANNEL = 'ezcv_credits';
/** A BroadcastChannel also delivers to the tab that posted. */
const THIS_TAB = Math.random().toString(36).slice(2);

export function shareCredits(userId: string, overview: CreditsOverview): void {
  if (typeof BroadcastChannel === 'undefined') return; // The other tabs read again when they get the focus.
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage({ from: THIS_TAB, userId, overview });
  channel.close();
}

/** Hears what the other tabs read. */
export function subscribeSharedCredits(receive: (userId: string, overview: CreditsOverview) => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = ({ data }: MessageEvent<{ from?: string; userId: string; overview: unknown }>) => {
    if (data?.from === THIS_TAB) return;
    // The other tab may still run another version of the app.
    const overview = CreditsOverviewSchema.safeParse(data?.overview);
    if (overview.success) receive(data.userId, overview.data);
  };
  return () => channel.close();
}
