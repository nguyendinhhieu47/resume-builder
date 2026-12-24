'use client';

import { useEffect, useRef, useState } from 'react';

import { decideMerge, mergeView, nextShown, type GuestLoad } from '../lib/auth-form';
import { hasGuestSessionEnded, loadGuestSummary } from './guest-session';

/** The keep-my-guest-work choice of the sign-in form. */
export function useGuestMerge(isGuest: boolean) {
  const [load, setLoad] = useState<GuestLoad>('loading');
  const [isChecked, setChecked] = useState(true);
  const [notice, setNotice] = useState<'mergeAsk' | 'guestEnded' | null>(null);
  const checkboxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isGuest) return;
    let active = true;
    loadGuestSummary().then((result) => {
      if (active) setLoad((shown) => nextShown(shown, result));
    });
    return () => {
      active = false;
    };
  }, [isGuest]);

  // A held submit moves focus to the choice it is waiting for.
  useEffect(() => {
    if (notice === 'mergeAsk') checkboxRef.current?.querySelector('input')?.focus();
  }, [notice]);

  /** The mergeGuest value to send, or null to hold the submit. */
  const prepare = async (): Promise<boolean | null> => {
    if (!isGuest) return false;
    setNotice(null);
    const fresh = await loadGuestSummary();
    if (hasGuestSessionEnded()) {
      setNotice('guestEnded');
      return null;
    }
    // `load` and `isChecked` are what was on screen at the press.
    const decision = decideMerge(load, fresh, isChecked);
    setLoad(decision.shows);
    if (!decision.send) {
      setNotice('mergeAsk');
      return null;
    }
    return decision.mergeGuest;
  };

  return { view: mergeView(load), isChecked, setChecked, notice, checkboxRef, prepare };
}
