'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { AlertDialog } from '@/components/dialog';
import { useCredits } from '@/features/ai-credits';
import { FormError, PasswordField } from '@/features/auth';
import { useAccount } from '@/lib/auth/use-account';

import { useAccountMessage } from '../hooks/use-account-message';
import { useLosses } from '../hooks/use-losses';
import { paidLoss } from '../lib/deletion';
import { checkPasswords, NO_PASSWORD_ERRORS, type PasswordFormState } from '../lib/password-form';
import { AccountIdentifier } from './account-identifier';

import styles from '../account.module.css';

export interface DeleteAccountDialogProps {
  email: string;
  isBusy: boolean;
  /** Resolves to why it did not work; null when the page is being left. */
  onDelete: (currentPassword: string) => Promise<PasswordFormState | null>;
  onClose: () => void;
}

export function DeleteAccountDialog({ email, isBusy, onDelete, onClose }: DeleteAccountDialogProps) {
  const t = useTranslations('workspace.account');
  const message = useAccountMessage();
  const tWorkspace = useTranslations('common.workspace');
  const tGeneral = useTranslations('common.general');
  const formId = useId();
  const { reload } = useAccount();
  const losses = useLosses();
  const credits = useCredits();
  const paid = paidLoss(credits);
  // Credits may have been bought or used on another device since the last reading.
  const { refresh } = credits;
  useEffect(() => void refresh(), [refresh]);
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
    const refused = await onDelete(password);
    if (!refused) return;
    setState(refused);
    if (refused.errors.current) {
      passwordRef.current?.focus();
      passwordRef.current?.select();
    } else {
      // The session may be over.
      void reload();
    }
  };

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
        {paid.kind === 'none' ? null : (
          <p className={styles.paidLoss}>
            {paid.kind === 'count' ? t('deletePaid', { count: paid.count }) : t('deletePaidUnknown')}
          </p>
        )}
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
