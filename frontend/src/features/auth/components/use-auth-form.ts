'use client';

import { useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from 'react';
import { unstable_rethrow } from 'next/navigation';

import {
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeClientSession,
} from '@/lib/auth/client-session';
import { clearGuestMarker } from '@/lib/auth/ensure-session';

import type { AuthActionResult } from '../actions/auth.action';
import {
  authErrorKey,
  firstInvalid,
  type AuthErrorKey,
  type AuthField,
  type AuthFieldErrors,
} from '../lib/auth-form';

const subscribeNothing = () => () => {};

interface AuthFormOptions<Values> {
  initial: Values;
  /** The fields in the order they appear, for focusing the first invalid one. */
  order: (keyof Values & AuthField)[];
  validate: (values: Values) => AuthFieldErrors;
  send: (values: Values, session: { isGuest: boolean }) => Promise<AuthActionResult>;
  fallbackError: AuthErrorKey;
  onSuccess?: () => void;
}

/** What the sign-in and sign-up forms share: values, errors, submitting and the guest session. */
export function useAuthForm<Values extends Partial<Record<AuthField, string>>>({
  initial,
  order,
  validate,
  send,
  fallbackError,
  onSuccess,
}: AuthFormOptions<Values>) {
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

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    setFormError(null);

    const found = validate(values);
    setErrors(found);
    const invalid = firstInvalid(found, order);
    if (invalid) {
      inputs.current[invalid]?.focus();
      return;
    }

    startTransition(async () => {
      if (isGuest) {
        clearGuestMarker();
      }
      try {
        const result = await send(values, { isGuest });
        if (!result.success) {
          setFormError(authErrorKey(result.error, fallbackError));
        } else {
          onSuccess?.();
        }
      } catch (error) {
        // The action's redirect arrives as a thrown error and must reach the router.
        unstable_rethrow(error);
        setFormError('serviceUnavailable');
      }
    });
  };

  return { isGuest, isReady, isPending, errors, formError, field, onSubmit };
}
