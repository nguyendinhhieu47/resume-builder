'use client';

import { useId, type FormEvent, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { CodeField } from '@/components/code-field';
import { Dialog } from '@/components/dialog';
import { TextField } from '@/components/text-field';
import { FormError, FormSuccess, PasswordField, ResendCode } from '@/features/auth';

import { useAccountMessage } from '../hooks/use-account-message';
import type { EmailChange } from '../hooks/use-email-change';
import { AccountIdentifier } from './account-identifier';

import styles from '../account.module.css';

const bold = (chunks: ReactNode) => <b>{chunks}</b>;

export interface ChangeEmailDialogProps {
  change: EmailChange;
  /** The account's current address. */
  email: string;
  onClose: () => void;
}

/** Two steps: the new address with the current password, then the code sent to it. */
export function ChangeEmailDialog({ change, email, onClose }: ChangeEmailDialogProps) {
  const t = useTranslations('workspace.account');
  const tWorkspace = useTranslations('common.workspace');
  const tGeneral = useTranslations('common.general');
  const formId = useId();
  const { state, pending } = change;
  const isCode = state.step === 'code';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void (isCode ? change.confirm(state.code) : change.request());
  };

  return (
    <Dialog
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      // A slip outside the dialog must not throw away what was typed.
      isDismissable={!state.address && !state.password}
      title={t('changeEmailTitle')}
      closeLabel={tWorkspace('close')}
      actions={
        <>
          <Button variant="text" onPress={onClose}>
            {/* At the code, "Cancel" would sound like calling the change off. */}
            {isCode ? tWorkspace('close') : tGeneral('cancel')}
          </Button>
          <Button type="submit" form={formId} isLoading={pending === (isCode ? 'confirm' : 'request')}>
            <SubmitLabel isCode={isCode} pending={pending} />
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.dialogFields} method="post" onSubmit={submit} noValidate>
        {isCode ? <CodeStep change={change} /> : <AddressStep change={change} email={email} />}
      </form>
    </Dialog>
  );
}

function SubmitLabel({ isCode, pending }: { isCode: boolean; pending: EmailChange['pending'] }) {
  const t = useTranslations('workspace.auth');
  if (isCode) return pending === 'confirm' ? t('verifying') : t('verifySubmit');
  return pending === 'request' ? t('sendingCode') : t('sendCode');
}

function AddressStep({ change, email }: { change: EmailChange; email: string }) {
  const t = useTranslations('workspace.account');
  const tAuth = useTranslations('workspace.auth');
  const message = useAccountMessage();
  const { state, pending, secondsLeft, waitAsked, refs, type } = change;
  // The address is known to be good; only the password has to be typed again.
  const isPasswordNext = Boolean(state.formError && state.address);

  return (
    <>
      <p className={styles.text}>{t('changeEmailLead')}</p>
      <AccountIdentifier email={email} />
      <TextField
        inputRef={refs.address}
        autoFocus={!isPasswordNext}
        name="email"
        label={t('newEmailLabel')}
        type="email"
        autoComplete="email"
        value={state.address}
        onChange={(value) => type('address', value)}
        errorMessage={message(state.errors.address)}
        isReadOnly={pending !== null}
        isRequired
      />
      <PasswordField
        inputRef={refs.password}
        autoFocus={isPasswordNext}
        name="currentPassword"
        label={t('currentPasswordLabel')}
        autoComplete="current-password"
        revealLabel={t('showCurrentPassword')}
        value={state.password}
        onChange={(value) => type('password', value)}
        errorMessage={message(state.errors.password)}
        isReadOnly={pending !== null}
        isRequired
      />
      <FormError message={message(state.formError)} />
      <div role="status" className={styles.status}>
        {/* Keyed: a new element, so that pressing too early has it read out again. */}
        {secondsLeft > 0 ? (
          <span key={waitAsked} className={styles.srOnly}>
            {tAuth('codeCooldown')}
          </span>
        ) : null}
      </div>
      {/* Outside the live region, which would read every second. */}
      {secondsLeft > 0 ? (
        <p className={styles.text}>{tAuth('codeCooldownSeconds', { seconds: secondsLeft })}</p>
      ) : null}
    </>
  );
}

function CodeStep({ change }: { change: EmailChange }) {
  const t = useTranslations('workspace.auth');
  const message = useAccountMessage();
  const { state, pending, secondsLeft, refs, type } = change;

  const resend = async () => {
    await change.resend();
    refs.code.current?.focus();
  };

  return (
    <>
      <p className={styles.text}>{t.rich('verifySentTo', { email: state.address, b: bold })}</p>
      <CodeField
        inputRef={refs.code}
        autoFocus
        label={t('codeLabel')}
        name="code"
        value={state.code}
        onChange={(value) => type('code', value)}
        onComplete={(code) => void change.confirm(code)}
        description={t('spamHint')}
        errorMessage={message(state.errors.code)}
        isReadOnly={pending === 'confirm'}
        isRequired
      />
      <FormError message={message(state.formError)} />
      <FormSuccess message={state.isResent ? t('codeSentAgain') : null} />
      <ResendCode secondsLeft={secondsLeft} onResend={() => void resend()} isSending={pending === 'resend'} />
      <div className={styles.start}>
        <Button variant="text" isDisabled={pending !== null} onPress={change.chooseAddress}>
          {t('otherEmail')}
        </Button>
      </div>
    </>
  );
}
