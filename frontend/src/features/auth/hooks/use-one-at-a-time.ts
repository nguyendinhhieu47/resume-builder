'use client';

import { useState } from 'react';

import { createOneAtATime } from '../lib/one-at-a-time';

/** One account action at a time; `pending` is the kind that is running. */
export function useOneAtATime<Kind extends string>() {
  const [pending, setPending] = useState<Kind | null>(null);
  const [run] = useState(() => createOneAtATime<Kind>(setPending));
  return { pending, run };
}
