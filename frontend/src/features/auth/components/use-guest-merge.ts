'use client';

import { useEffect, useRef, useState } from 'react';

import { decideMerge, mergeView, nextShown, type GuestLoad } from '../lib/auth-form';
import { hasGuestSessionEnded, loadGuestSummary } from './guest-session';

/** The keep-my-guest-work choice of the sign-in form. */
export function useGuestMerge(isGuest: boolean) {
  const [load, setLoad] = useState<GuestLoad>('loading');
  const [isChecked, setChecked] = useState(true);
  const [notice, setNotice] = useState<'mergeAsk' | 'mergeUnreachable' | 'guestEnded' | null>(null);
  // The last reload failed, so the page promises nothing and the next press goes on.
  const [isUnreachable, setUnreachable] = useState(false);
  const checkboxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isGuest) return;
    let active = true;
    loadGuestSummary().then((result) => {
      // Not tied to `active`: the refused refresh that ends the session also turns isGuest off.
      if (hasGuestSessionEnded()) setNotice('guestEnded');
      else if (active) setLoad((shown) => nextShown(shown, result));
    });
    return () => {
      active = false;
    };
  }, [isGuest]);

  // A held submit moves focus to the choice it is waiting for.
  useEffect(() => {
    if (notice === 'mergeAsk' || notice === 'mergeUnreachable') checkboxRef.current?.querySelector('input')?.focus();
  }, [notice]);

  /** The mergeGuest value to send, or null to hold the submit. */
  const prepare = async (): Promise<boolean | null> => {
    if (!isGuest) return false;
    const fresh = await loadGuestSummary();
    if (hasGuestSessionEnded()) {
      setNotice('guestEnded');
      return null;
    }
    // `load` and `isChecked` are what was on screen at the press.
    const decision = decideMerge(load, fresh, isChecked, isUnreachable);
    setLoad(decision.shows);
    setUnreachable(fresh === 'failed');
    if (!decision.send) {
      setNotice(decision.reason === 'ask' ? 'mergeAsk' : 'mergeUnreachable');
      return null;
    }
    return decision.mergeGuest;
  };

  return {
    view: mergeView(load),
    isChecked,
    setChecked,
    isUnreachable,
    notice,
    dismissNotice: () => setNotice(null),
    checkboxRef,
    prepare,
  };
}
