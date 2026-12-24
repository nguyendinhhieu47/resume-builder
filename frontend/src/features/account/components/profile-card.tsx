'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Info } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { TextField } from '@/components/text-field';
import type { AuthUser } from '@/contracts/auth.contract';
import { FormError, useOneAtATime } from '@/features/auth';
import type { AccountErrorMessage } from '@/lib/auth/account-errors';
import { broadcastAccountChange } from '@/lib/auth/client-session';
import { runWithFreshSession } from '@/lib/auth/fresh-session';
import { useAccount } from '@/lib/auth/use-account';

import { updateProfileAction } from '../actions/account-page.action';
import { useNotice } from '../hooks/use-notice';
import {
  profileChanges,
  profileProblems,
  profileRefused,
  shownProfile,
  UNTOUCHED,
  type ProfileErrors,
  type ProfileValues,
} from '../lib/profile-form';

import styles from '../account.module.css';

type Input = HTMLInputElement | HTMLTextAreaElement;

export function ProfileCard({ account }: { account: AuthUser }) {
  const t = useTranslations('workspace.account');
  const tAuth = useTranslations('workspace.auth');
  const { reload, update } = useAccount();
  const notify = useNotice();
  const { pending, run } = useOneAtATime<'save'>();

  const [draft, setDraft] = useState(UNTOUCHED);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [formError, setFormError] = useState<AccountErrorMessage | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<Input>(null);
  const usernameRef = useRef<Input>(null);

  const saved: ProfileValues = { name: account.name, username: account.username ?? '' };
  const shown = shownProfile(saved, draft);
  const changes = profileChanges(saved, draft);
  const hasChanges = Object.keys(changes).length > 0;
  const message = (error: AccountErrorMessage | null | undefined) => error && tAuth(error.key, error.values);

  const type = (field: keyof ProfileValues) => (value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const showErrors = (found: ProfileErrors) => {
    setErrors(found);
    if (found.name) nameRef.current?.focus();
    else if (found.username) usernameRef.current?.focus();
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!hasChanges) return;
    setFormError(null);
    const problems = profileProblems(changes);
    showErrors(problems);
    if (problems.name || problems.username) return;

    const result = await run('save', () => runWithFreshSession(() => updateProfileAction(changes)));
    if (!result) return;
    if (result.ok) {
      update(result.data);
      setDraft(UNTOUCHED);
      broadcastAccountChange();
      notify(t('profileSaved'));
      // The button is disabled again and would drop the focus.
      headingRef.current?.focus({ preventScroll: true });
      return;
    }
    const refused = profileRefused(result);
    showErrors(refused.errors);
    setFormError(refused.formError);
    // The answer may be what got lost, or the session is over.
    if (refused.formError) void reload();
  };

  return (
    <Card className={styles.card}>
      <form className={styles.section} method="post" onSubmit={(event) => void save(event)} noValidate>
        <h2 ref={headingRef} className={styles.heading} tabIndex={-1}>
          {t('profileTitle')}
        </h2>
        <div className={styles.profile}>
          <Avatar name={account.name} size={72} />
          <div className={styles.fields}>
            <TextField
              inputRef={nameRef}
              name="name"
              label={t('nameLabel')}
              autoComplete="name"
              value={shown.name}
              onChange={type('name')}
              errorMessage={message(errors.name)}
              isReadOnly={pending !== null}
              isRequired
            />
            <TextField
              inputRef={usernameRef}
              name="handle"
              label={t('usernameLabel')}
              // Not the field a password manager signs in with.
              autoComplete="off"
              autoCorrect="off"
              spellCheck="false"
              value={shown.username}
              onChange={type('username')}
              supportingText={`${window.location.origin}/r/${shown.username.trim() || '…'}/…`}
              errorMessage={message(errors.username)}
              isReadOnly={pending !== null}
              isRequired
            />
            {/* Mounted before its text, so that the text is read out. */}
            <div role="status" className={styles.status}>
              {changes.username ? (
                <p className={styles.hint} data-status="info">
                  <Info aria-hidden="true" />
                  <span>{t('oldLinksKeepWorking')}</span>
                </p>
              ) : null}
            </div>
            <FormError message={message(formError)} />
            <div className={styles.end}>
              <Button type="submit" isDisabled={!hasChanges} isLoading={pending !== null}>
                {pending ? t('saving') : t('save')}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </Card>
  );
}
