'use client';

import { useSyncExternalStore } from 'react';

import { isSharedPcMode, registerWorkspaceCleanupHook } from '../workspace/storage';
import { NEW_HERE, createMascotMemory, type MascotMemory } from './memory';

export const mascotMemory = createMascotMemory(() =>
  isSharedPcMode() ? window.sessionStorage : window.localStorage,
);

registerWorkspaceCleanupHook(mascotMemory.forget);

export function useMascotMemory(): MascotMemory {
  return useSyncExternalStore(mascotMemory.subscribe, mascotMemory.getSnapshot, () => NEW_HERE);
}
