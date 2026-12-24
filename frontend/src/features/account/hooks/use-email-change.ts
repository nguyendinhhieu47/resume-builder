'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import type { AuthUser } from '@/contracts/auth.contract';
import { codeProblem, RESEND_WAIT_SECONDS, useOneAtATime, useResendTimer } from '@/features/auth';
import type { AccountResult } from '@/lib/auth/account-result';
import { broadcastAccountChange } from '@/lib/auth/client-session';
import { runWithFreshSession } from '@/lib/auth/fresh-session';
import { useAccount } from '@/lib/auth/use-account';

import {
  cancelEmailChangeAction,
  confirmEmailChangeAction,
  requestEmailChangeAction,
  resendEmailChangeAction,
} from '../actions/account-page.action';
import {
  askedAgain,
  calledOff,
  checkRequest,
  codeRefused,
  confirmRefused,
  leftBehind,
  otherAddress,
  requestAnswered,
  seeAccount,
  startEmailChange,
  typed,
  withoutMessages,
} from '../lib/email-change';
import { useNotice } from './use-notice';

type Input = HTMLInputElement | HTMLTextAreaElement;

/**
 * The email change of the account page. It belongs to the card, not to its dialog: closing the
 * dialog does not lose what a request in progress answers.
 */
export function useEmailChange(account: AuthUser) {
  const t = useTranslations('workspace.account');
  const { reload, update } = useAccount();
  const { secondsLeft, waitFor } = useResendTimer(account.pendingEmailResendAvailableAt);
  const notify = useNotice();
  const { pending, run } = useOneAtATime<'request' | 'resend' | 'confirm' | 'cancel'>();

  /** How often a code was asked for while there was still a wait. */
  const [waitAsked, setWaitAsked] = useState(0);
  const [stored, setState] = useState(() => startEmailChange(account));
  const state = seeAccount(stored, account);
  if (state !== stored) setState(state);

  const addressRef = useRef<Input>(null);
  const passwordRef = useRef<Input>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  /** Selected, so that typing starts anew; focus also reads the error out. */
  const correct = (field: Input | null) => {
    field?.focus();
    field?.select();
  };

  /** The account may be other than shown: a change dropped or made, or a session that is over. */
  const readAgain = async (result: AccountResult<unknown>) => {
    if (!result.ok && result.code === 'CODE_COOLDOWN') {
      waitFor(result.meta.retryAfterSeconds ?? RESEND_WAIT_SECONDS);
    }
    broadcastAccountChange();
    await reload();
  };

  const request = async () => {
    const checked = checkRequest(state);
    setState(checked);
    if (checked.errors.address) return correct(addressRef.current);
    if (checked.errors.password) return correct(passwordRef.current);
    // The countdown on screen says why; have it read out again.
    if (secondsLeft > 0) return setWaitAsked((times) => times + 1);

    const { address: email, password: currentPassword } = checked;
    const result = await run('request', () =>
      runWithFreshSession(() => requestEmailChangeAction({ email, currentPassword }))
    );
    if (!result) return;
    setState((current) => requestAnswered(current, result));
    if (result.ok) {
      update(result.data);
      broadcastAccountChange();
      return;
    }
    if (result.code === 'CURRENT_PASSWORD_WRONG') return correct(passwordRef.current);
    if (['VALIDATION_ERROR', 'EMAIL_TAKEN', 'EMAIL_UNCHANGED'].includes(result.code)) {
      return correct(addressRef.current);
    }
    await readAgain(result);
  };

  /** Resolves to whether a new code was sent. */
  const resend = async (): Promise<boolean> => {
    setState(withoutMessages);
    const result = await run('resend', () => runWithFreshSession(resendEmailChangeAction));
    if (!result) return false;
    setState((current) => askedAgain(current, result));
    if (result.ok) waitFor(RESEND_WAIT_SECONDS);
    await readAgain(result);
    return result.ok;
  };

  const confirm = async (entered: string) => {
    const problem = codeProblem(entered);
    if (problem) {
      setState((current) => codeRefused(current, problem));
      return correct(codeRef.current);
    }
    setState(withoutMessages);
    const result = await run('confirm', () => runWithFreshSession(() => confirmEmailChangeAction(entered)));
    if (!result) return;
    if (result.ok) {
      update(result.data);
      broadcastAccountChange();
      notify(t('emailChanged', { email: result.data.email ?? '' }));
      return;
    }
    setState((current) => confirmRefused(current, result));
    if (result.code === 'CODE_INVALID' || result.code === 'CODE_ATTEMPTS_EXCEEDED') {
      return correct(codeRef.current);
    }
    await readAgain(result);
  };

  /** Resolves to whether the change is off. */
  const cancel = async (): Promise<boolean> => {
    setState(withoutMessages);
    const result = await run('cancel', () => runWithFreshSession(cancelEmailChangeAction));
    if (!result) return false;
    if (!result.ok) setState((current) => confirmRefused(current, result));
    await readAgain(result);
    if (result.ok) {
      setState(calledOff);
      notify(t('changeCancelled'));
    }
    return result.ok;
  };

  return {
    state,
    pending,
    secondsLeft,
    waitAsked,
    refs: { address: addressRef, password: passwordRef, code: codeRef },
    type: (field: 'address' | 'password' | 'code', value: string) =>
      setState((current) => typed(current, field, value)),
    chooseAddress: () => setState(otherAddress),
    /** The dialog was closed. */
    leave: () => setState((current) => leftBehind(current, account)),
    request,
    resend,
    confirm,
    cancel,
  };
}

export type EmailChange = ReturnType<typeof useEmailChange>;
