'use client';

import { useEffect, useRef, useState } from 'react';

import { decideMerge, nextShown, workView, type GuestLoad, type HoldReason } from '../lib/auth-form';
import { hasGuestSession, loadGuestWork } from './guest-session';

export type GuestMerge = ReturnType<typeof useGuestMerge>;

/** The keep-my-guest-work choice of the sign-in and sign-up forms. */
export function useGuestMerge() {
  const [load, setLoad] = useState<GuestLoad>('loading');
  const [isChecked, setChecked] = useState(true);
  const [notice, setNotice] = useState<HoldReason | null>(null);
  // The last reload failed, so the page promises nothing and the next press goes on.
  const [isUnreachable, setUnreachable] = useState(false);
  const checkboxRef = useRef<HTMLDivElement>(null);
  // Whether there was a guest session when the page opened; it can end at any request.
  const hadSession = useRef(false);

  useEffect(() => {
    let active = true;
    hadSession.current = hasGuestSession();
    void loadGuestWork().then((result) => {
      if (!active) return;
      if (hadSession.current && !hasGuestSession()) {
        hadSession.current = false;
        setNotice('guestEnded');
      }
      setLoad((shown) => nextShown(shown, result));
    });
    return () => {
      active = false;
    };
  }, []);

  // A held submit moves focus to the choice it is waiting for.
  useEffect(() => {
    if (notice) checkboxRef.current?.querySelector('input')?.focus();
  }, [notice]);

  /** What to do with the work (null: there is none), or null to hold the submit. */
  const prepare = async (): Promise<{ keep: boolean | null } | null> => {
    const fresh = await loadGuestWork();
    const isEnded = hadSession.current && !hasGuestSession();
    // `load` and `isChecked` are what was on screen at the press.
    const decision = decideMerge(load, fresh, { isChecked, isWarned: isUnreachable, isEnded });
    if (isEnded) hadSession.current = false;
    setLoad(decision.shows);
    setUnreachable(fresh === 'failed');
    if (decision.send) return { keep: decision.keep };
    setNotice(decision.reason);
    return null;
  };

  return {
    view: workView(load),
    isChecked,
    setChecked,
    /** The page cannot promise that the work moves. */
    isUncertain: load === 'failed' || isUnreachable,
    notice,
    dismissNotice: () => setNotice(null),
    checkboxRef,
    prepare,
  };
}
