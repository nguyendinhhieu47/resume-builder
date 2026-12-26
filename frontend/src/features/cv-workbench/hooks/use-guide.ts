'use client';

import { useEffect, useEffectEvent, useReducer, useRef } from 'react';
import { useLocale } from 'next-intl';

import type { AppLocale } from '@/i18n/locales';
import { asksAddress } from '@/lib/mascot/address';
import { mascotMemory, useMascotMemory } from '@/lib/mascot/use-mascot-memory';

import { canGreet, endsGreeting, guideReducer, type GuideEvent, type GuideState } from '../lib/guide-flow';
import type { BuilderViewMode } from '../lib/workbench-url-state';
import type { UseCvBuilderReturn } from './use-cv-builder';

export interface Guide {
  state: GuideState;
  /** The mascot stands in the corner of the panel. */
  isVisible: boolean;
  send: (event: GuideEvent) => void;
}

/** The mascot of the builder. `mode` is the open tool, also under the full preview. */
export function useGuide(builder: UseCvBuilderReturn, mode: BuilderViewMode): Guide {
  const { isOpen, isTrashed, pendingRemoteUpdate, viewMode, setViewMode, setSelection } = builder;
  const locale = useLocale() as AppLocale;
  const memory = useMascotMemory();
  const [state, dispatch] = useReducer(guideReducer, { kind: 'idle' });
  const hasOpened = useRef(false);

  const send = (event: GuideEvent) => {
    if (endsGreeting(state, event)) mascotMemory.update({ hasMet: true });
    if (event.type === 'startTour') {
      // Where the first stop is.
      setViewMode('split');
      setSelection(null);
    }
    dispatch(event);
  };

  const hasConflict = pendingRemoteUpdate !== null;
  const greet = useEffectEvent(() => {
    // Read here: the first render still has the snapshot of the server.
    const now = mascotMemory.getSnapshot();
    if (!canGreet({ memory: now, mode: viewMode, isTrashed, hasConflict })) return;
    dispatch({ type: 'greet', asksAddress: asksAddress(locale) && now.address === null });
  });
  // Once for each opening. If this is not the moment, the greeting waits for the next one.
  useEffect(() => {
    if (!isOpen || hasOpened.current) return;
    hasOpened.current = true;
    greet();
  }, [isOpen]);

  const isAway = mode === 'ai' || viewMode === 'preview' || isTrashed || hasConflict;
  useEffect(() => {
    if (isAway) dispatch({ type: 'away' });
  }, [isAway]);

  const endByTyping = useEffectEvent(() => send({ type: 'typed' }));
  const isInTheWay = state.kind === 'greeting' || state.kind === 'tour';
  useEffect(() => {
    if (!isInTheWay) return;
    const handleInput = () => endByTyping();
    document.addEventListener('input', handleInput);
    return () => document.removeEventListener('input', handleInput);
  }, [isInTheWay]);

  return {
    state,
    isVisible: isOpen && !memory.isHidden && mode !== 'ai' && viewMode !== 'preview',
    send,
  };
}
