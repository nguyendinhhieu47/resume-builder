'use client';

import dynamic from 'next/dynamic';

import { Skeleton } from '@/components/skeleton';

/** The drawing is loaded only where the board is shown, which is not where credits are for sale. */
export const LazyDonationBoard = dynamic(() => import('./donation-board').then((m) => m.DonationBoard), {
  loading: () => <Skeleton height={360} radius={20} />,
});
