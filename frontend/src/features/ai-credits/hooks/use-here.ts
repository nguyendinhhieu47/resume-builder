'use client';

import { usePathname, useSearchParams } from 'next/navigation';

/** The open page with its query, for a link that leads back to it. */
export function useHere(): string {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return search ? `${pathname}?${search}` : pathname;
}
