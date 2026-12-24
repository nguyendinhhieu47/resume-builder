'use client';

import { useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from 'react';
import { unstable_rethrow } from 'next/navigation';

import {
  broadcastAuthEvent,
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeClientSession,
} from '@/lib/auth/client-session';
import { forgetGuestChoice, noteGuestChoice, settleGuestWork } from '@/lib/workspace/guest-handover';

import type { AuthActionResult } from '../actions/auth.action';
import {
  authErrorKey,
  firstInvalid,
  type AuthErrorKey,
  type AuthField,
  type AuthFieldErrors,
} from '../lib/auth-form';

const subscribeNothing = () => () => {};

/** Before the next page reads the account's drafts, and before the other tabs look. */
function finishSignIn(): void {
  settleGuestWork();
  const user = getClientSessionSnapshot();
  if (user && !user.isAnonymous) broadcastAuthEvent('login');
}

interface AuthFormOptions<Values, Extra> {
  initial: Values;
  /** The fields in the order they appear, for focusing the first invalid one. */
  order: (keyof Values & AuthField)[];
  validate: (values: Values) => AuthFieldErrors;
  /**
   * Runs right before sending. What it returns goes to `send`; null holds the submit, for the
   * person to see something first. `force` is the person saying to go on anyway.
   */
  prepare: (session: { isGuest: boolean; force: boolean }) => Promise<Extra | null>;
  /** Whether what a guest made in this browser goes into the account; null when nobody was asked. */
  keepsGuestWork: (session: { isGuest: boolean }, extra: Extra) => boolean | null;
  send: (values: Values, extra: Extra) => Promise<AuthActionResult>;
  /** Every submit starts here, valid or not: what the last one said is out of date. */
  onAttempt: () => void;
  fallbackError: AuthErrorKey;
  onSuccess?: () => void;
}

/** What the sign-in and sign-up forms share: values, errors, submitting and the guest session. */
export function useAuthForm<Values extends Partial<Record<AuthField, string>>, Extra>({
  initial,
  order,
  validate,
  prepare,
  keepsGuestWork,
  send,
  onAttempt,
  fallbackError,
  onSuccess,
}: AuthFormOptions<Values, Extra>) {
  const sessionUser = useSyncExternalStore(
    subscribeClientSession,
    getClientSessionSnapshot,
    getServerSessionSnapshot
  );
  const isGuest = Boolean(sessionUser?.isAnonymous);
  // Before hydration a press would submit the form natively and clear what was typed.
  const isReady = useSyncExternalStore(subscribeNothing, () => true, () => false);

  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [formError, setFormError] = useState<AuthErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputs = useRef<Partial<Record<AuthField, HTMLInputElement | HTMLTextAreaElement | null>>>({});

  const field = (name: keyof Values & AuthField) => ({
    name,
    value: values[name] ?? '',
    onChange: (value: string) => {
      setValues((current) => ({ ...current, [name]: value }));
      setErrors((current) => ({ ...current, [name]: undefined }));
    },
    inputRef: (element: HTMLInputElement | HTMLTextAreaElement | null) => {
      inputs.current[name] = element;
    },
    isRequired: true,
    isReadOnly: isPending,
  });

  const submit = (force = false) => {
    if (isPending) return;
    setFormError(null);
    onAttempt();

    const found = validate(values);
    setErrors(found);
    const invalid = firstInvalid(found, order);
    if (invalid) {
      inputs.current[invalid]?.focus();
      return;
    }

    startTransition(async () => {
      try {
        const extra = await prepare({ isGuest, force });
        if (extra === null) return;
        noteGuestChoice(keepsGuestWork({ isGuest }, extra));
        const result = await send(values, extra);
        if (!result.success) {
          forgetGuestChoice();
          setFormError(authErrorKey(result.error, fallbackError));
        } else {
          finishSignIn();
          onSuccess?.();
        }
      } catch (error) {
        // The action's redirect arrives as a thrown error and must reach the router.
        finishSignIn();
        unstable_rethrow(error);
        forgetGuestChoice();
        setFormError('serviceUnavailable');
      }
    });
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submit();
  };

  return { isGuest, isReady, isPending, errors, formError, field, onSubmit, submit };
}
