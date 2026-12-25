import type { CreditsOverview } from '../../../../contracts/billing.contract.ts';
import type { CreditsView } from '../ezcv-access.ts';

export const overview = (patch: Partial<CreditsOverview> = {}): CreditsOverview => ({
  configured: true,
  available: true,
  reason: null,
  free: 3,
  paid: 0,
  next: 'free',
  trialExhausted: false,
  resumesAt: null,
  unlimited: false,
  trialPending: false,
  trialUsedBefore: false,
  ...patch,
});

export const refused = (reason: string, patch: Partial<CreditsOverview> = {}): CreditsOverview =>
  overview({ available: false, reason, next: null, ...patch });

export const registered = (seen: CreditsOverview | null): CreditsView => ({ isRegistered: true, overview: seen });
export const guest = (seen: CreditsOverview | null): CreditsView => ({ isRegistered: false, overview: seen });

export const NEXT_DAY = '2026-12-25T17:00:00Z';
