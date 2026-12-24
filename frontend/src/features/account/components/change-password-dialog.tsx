'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Dialog } from '@/components/dialog';
import { FormError, PasswordField, useIsOnPage, type useOneAtATime } from '@/features/auth';
import { accountErrorMessage } from '@/lib/auth/account-errors';
import { broadcastAccountChange } from '@/lib/auth/client-session';
import { runWithFreshSession } from '@/lib/auth/fresh-session';
import { useAccount } from '@/lib/auth/use-account';

import { changePasswordAction } from '../actions/account-page.action';
import { useAccountMessage } from '../hooks/use-account-message';
import { useNotice } from '../hooks/use-notice';
import { checkPasswords, NO_PASSWORD_ERRORS, passwordRefused, type PasswordFormState } from '../lib/password-form';
import { AccountIdentifier } from './account-identifier';

import styles from '../account.module.css';

type Input = HTMLInputElement | HTMLTextAreaElement;

export interface ChangePasswordDialogProps {
  email: string;
  isBusy: boolean;
  run: ReturnType<typeof useOneAtATime<'password'>>['run'];
  onClose: () => void;
}

export function ChangePasswordDialog({ email, isBusy, run, onClose }: ChangePasswordDialogProps) {
  const t = useTranslations('workspace.account');
  const tAuth = useTranslations('workspace.auth');
  const message = useAccountMessage();
  const tWorkspace = useTranslations('common.workspace');
  const tGeneral = useTranslations('common.general');
  const formId = useId();
  const { reload } = useAccount();
  const notify = useNotice();
  const { isOnPage: isDialogOpen } = useIsOnPage();

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [state, setState] = useState(NO_PASSWORD_ERRORS);
  const currentRef = useRef<Input>(null);
  const nextRef = useRef<Input>(null);

  const show = (shown: PasswordFormState) => {
    setState(shown);
    const field = shown.errors.current ? currentRef : shown.errors.next ? nextRef : null;
    field?.current?.focus();
    field?.current?.select();
  };

  const typed = (field: 'current' | 'next') =>
    setState((shown) => ({ ...shown, errors: { ...shown.errors, [field]: undefined } }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    const errors = checkPasswords({ current, next });
    show({ errors, formError: null });
    if (errors.current || errors.next) return;

    const result = await run('password', () =>
      runWithFreshSession(() => changePasswordAction({ currentPassword: current, newPassword: next }))
    );
    if (!result) return;
    if (result.ok) {
      broadcastAccountChange();
      // An email change that was waiting for its code is called off with it.
      void reload();
      notify(t('passwordChanged'));
      // Closed meanwhile: another dialog may be open now.
      if (isDialogOpen()) onClose();
      return;
    }
    const refused = passwordRefused(result);
    if (isDialogOpen()) show(refused);
    // Closed meanwhile: say that the password is still the old one, and why.
    else notify(`${t('passwordNotChanged')} ${message(accountErrorMessage(result.code, result.meta))}`);
    // The answer may be what got lost, or the session is over.
    if (refused.formError) void reload();
  };

  return (
    <Dialog
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      // A slip outside the dialog must not throw away what was typed.
      isDismissable={!current && !next}
      title={t('changePassword')}
      closeLabel={tWorkspace('close')}
      actions={
        <>
          <Button variant="text" onPress={onClose}>
            {tGeneral('cancel')}
          </Button>
          <Button type="submit" form={formId} isLoading={isBusy}>
            {isBusy ? t('saving') : t('changePassword')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className={styles.dialogFields}
        method="post"
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        <p className={styles.text}>{t('changePasswordLead')}</p>
        <AccountIdentifier email={email} />
        <PasswordField
          inputRef={currentRef}
          autoFocus
          name="currentPassword"
          label={t('currentPasswordLabel')}
          autoComplete="current-password"
          revealLabel={t('showCurrentPassword')}
          value={current}
          onChange={(value) => {
            setCurrent(value);
            typed('current');
          }}
          errorMessage={message(state.errors.current)}
          isReadOnly={isBusy}
          isRequired
        />
        <PasswordField
          inputRef={nextRef}
          name="newPassword"
          label={tAuth('newPasswordLabel')}
          autoComplete="new-password"
          revealLabel={tAuth('showNewPassword')}
          supportingText={tAuth('passwordHint')}
          value={next}
          onChange={(value) => {
            setNext(value);
            typed('next');
          }}
          errorMessage={message(state.errors.next)}
          isReadOnly={isBusy}
          isRequired
        />
        <FormError message={message(state.formError)} />
      </form>
    </Dialog>
  );
}
