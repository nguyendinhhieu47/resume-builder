'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { AlertDialog } from '@/components/dialog';
import { FormError, PasswordField } from '@/features/auth';
import type { AccountErrorMessage } from '@/lib/auth/account-errors';
import type { AccountRefusal } from '@/lib/auth/account-result';
import { useAccount } from '@/lib/auth/use-account';

import { useLosses } from '../hooks/use-losses';
import { checkPasswords, NO_PASSWORD_ERRORS, passwordRefused } from '../lib/password-form';
import { AccountIdentifier } from './account-identifier';

import styles from '../account.module.css';

export interface DeleteAccountDialogProps {
  email: string;
  isBusy: boolean;
  /** Resolves to why the account is still there; null when it is gone. */
  onDelete: (currentPassword: string) => Promise<AccountRefusal | null>;
  onClose: () => void;
}

export function DeleteAccountDialog({ email, isBusy, onDelete, onClose }: DeleteAccountDialogProps) {
  const t = useTranslations('workspace.account');
  const tAuth = useTranslations('workspace.auth');
  const tWorkspace = useTranslations('common.workspace');
  const tGeneral = useTranslations('common.general');
  const formId = useId();
  const { reload } = useAccount();
  const losses = useLosses();
  const [password, setPassword] = useState('');
  const [state, setState] = useState(NO_PASSWORD_ERRORS);
  const passwordRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    const errors = checkPasswords({ current: password });
    setState({ errors, formError: null });
    if (errors.current) {
      passwordRef.current?.focus();
      return;
    }
    const refusal = await onDelete(password);
    if (!refusal) return;
    const refused = passwordRefused(refusal);
    setState(refused);
    if (refused.errors.current) {
      passwordRef.current?.focus();
      passwordRef.current?.select();
    } else {
      // The session may be over.
      void reload();
    }
  };

  const message = (error: AccountErrorMessage | null | undefined) => error && tAuth(error.key, error.values);
  /** Without a number while the count is unknown; not at all when there is nothing to lose. */
  const lost = (key: 'deleteCvs' | 'deleteLetters' | 'deleteApplications', count: number | null) =>
    count === 0 ? null : <li>{count === null ? t(`${key}Uncounted`) : t(key, { count })}</li>;

  return (
    <AlertDialog
      isOpen
      // Once started it cannot be cancelled.
      onOpenChange={(isOpen) => {
        if (!isOpen && !isBusy) onClose();
      }}
      isCloseDisabled={isBusy}
      title={t('deleteDialogTitle')}
      icon={<Trash2 />}
      closeLabel={tWorkspace('close')}
      actions={
        <>
          <Button variant="text" isDisabled={isBusy} onPress={onClose}>
            {tGeneral('cancel')}
          </Button>
          <Button type="submit" form={formId} className={styles.danger} icon={<Trash2 />} isLoading={isBusy}>
            {isBusy ? t('deleting') : t('deleteConfirm')}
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
        <p>{t('deleteLead')}</p>
        <ul className={styles.losses}>
          {lost('deleteCvs', losses.cvs)}
          {lost('deleteLetters', losses.letters)}
          {lost('deleteApplications', losses.applications)}
          <li>{t('deleteLinks')}</li>
        </ul>
        <AccountIdentifier email={email} />
        <PasswordField
          inputRef={passwordRef}
          name="currentPassword"
          label={t('currentPasswordLabel')}
          autoComplete="current-password"
          revealLabel={t('showCurrentPassword')}
          value={password}
          onChange={(value) => {
            setPassword(value);
            setState(NO_PASSWORD_ERRORS);
          }}
          errorMessage={message(state.errors.current)}
          isReadOnly={isBusy}
          isRequired
        />
        <FormError message={message(state.formError)} />
      </form>
    </AlertDialog>
  );
}
