'use client';

import { useEffect, useEffectEvent } from 'react';

import { backStack } from '@/lib/back-stack';

/** While it is active, the browser's Back calls `onBack` instead of leaving the page. */
export function useClosesOnBack(isActive: boolean, onBack: () => void) {
  const handleBack = useEffectEvent(onBack);

  useEffect(() => {
    if (!isActive) return;
    return backStack().open(() => handleBack());
  }, [isActive]);
}
