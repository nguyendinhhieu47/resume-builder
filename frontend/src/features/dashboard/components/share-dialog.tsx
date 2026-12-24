'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Copy, Globe, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Dialog } from '@/components/dialog';
import { LinearProgress } from '@/components/progress';
import { LinkButton } from '@/components/link-button';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { emailState, isPublishBlocked, type EmailState } from '@/lib/auth/email-confirmation';
import { useAccount } from '@/lib/auth/use-account';
import { verifyEmailPath } from '@/lib/redirect';
import type { StoredDocumentRecord } from '@/lib/workspace-store';

import { useShareState } from '../hooks/use-share-state';
import { publicPath } from '../lib/document-links';
import {
  sharePasswordProblem,
  sharingFailure,
  type SharePasswordProblem,
  type SharePatch,
} from '../lib/sharing';
import styles from './dialogs.module.css';

interface ShareDialogProps {
  doc: StoredDocumentRecord;
  /** In the link of a document that carries no owner. */
  username: string;
  /** A change of the document is on its way. */
  isBusy: boolean;
  onClose: () => void;
  /** Resolves to the stored document, or `null` when the page is being left; throws translated errors. */
  onSave: (id: string, patch: SharePatch) => Promise<StoredDocumentRecord | null>;
  /** Gets the document as the server has it, read when the dialog asks. */
  onRead: (doc: StoredDocumentRecord) => void;
  onSignedOut: () => void;
}

const PROBLEM_KEY: Record<SharePasswordProblem, string> = {
  empty: 'sharePasswordEmpty',
  edgeSpace: 'sharePasswordSpaces',
  tooLong: 'sharePasswordTooLong',
};

type Place = 'public' | 'password' | 'link';

/** A password manager must not fill the password of the account into the one that gets shared. */
function markNotACredential(input: HTMLInputElement | HTMLTextAreaElement | null) {
  if (!input) return;
  input.setAttribute('data-lpignore', 'true');
  input.setAttribute('data-1p-ignore', 'true');
  input.setAttribute('data-form-type', 'other');
}

export function ShareDialog({ doc, username, isBusy, onClose, onSave, onRead, onSignedOut }: ShareDialogProps) {
  const t = useTranslations('workspace.dashboard');
  const { sharing, check, confirm, recheck } = useShareState(doc.id, isBusy, onRead, onSignedOut);
  const [password, setPassword] = useState('');
  const [isPasswordUnlocked, setPasswordUnlocked] = useState(false);
  const [error, setError] = useState<{ at: Place; text: string } | null>(null);
  const [saving, setSaving] = useState<Place | 'removal' | null>(null);
  const [done, setDone] = useState<'passwordSaved' | 'passwordRemoved' | null>(null);
  const [isCopied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(null);
  const email = emailState(useAccount({ isCachedEnough: true }));
  const [refusal, setRefusal] = useState<{ emailThen: EmailState } | null>(null);
  const confirmLink = useRef<HTMLAnchorElement>(null);
  const confirmReason = useId();
  const publicSwitch = useRef<HTMLDivElement>(null);

  const passwordInput = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const setPasswordInput = useCallback((input: HTMLInputElement | HTMLTextAreaElement | null) => {
    passwordInput.current = input;
    markNotACredential(input);
  }, []);

  useEffect(() => () => clearTimeout(copiedTimer.current ?? undefined), []);

  const path = publicPath({ ownerUsername: doc.ownerUsername, slug: sharing?.slug ?? doc.slug }, username);
  const url = `${window.location.origin}${path}`;
  const isLocked = check !== 'done' || saving !== null || isBusy;
  const isBlocked = sharing !== null && isPublishBlocked({ isPublic: sharing.isPublic, email, refusal });

  // A disabled switch cannot keep the focus: go on to what can be done about it. The browser may
  // have dropped the focus to the body already.
  useLayoutEffect(() => {
    const focused = document.activeElement;
    if (isBlocked && (focused === document.body || publicSwitch.current?.contains(focused))) {
      confirmLink.current?.focus();
    }
  }, [isBlocked]);

  const save = async (at: Place, patch: SharePatch, busy: Place | 'removal' = at): Promise<boolean> => {
    setSaving(busy);
    setError(null);
    setDone(null);
    try {
      const saved = await onSave(doc.id, patch);
      if (saved) confirm(saved);
      return saved !== null;
    } catch (failure) {
      const said = sharingFailure(failure, email, t('shareFailed'));
      if ('refusal' in said) setRefusal(said.refusal);
      else setError({ at, text: said.error });
      // The answer may be what got lost: ask what the document is like now.
      recheck();
      return false;
    } finally {
      setSaving(null);
    }
  };

  const savePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (isLocked || !sharing) return;
    const problem = sharePasswordProblem(password);
    if (problem) return setError({ at: 'password', text: t(PROBLEM_KEY[problem]) });
    if (await save('password', { sharePassword: password })) {
      setPassword('');
      setDone('passwordSaved');
    }
  };

  const removePassword = async () => {
    if (isLocked) return;
    const isRemoved = await save('password', { sharePassword: '' }, 'removal');
    // The button goes with the password, or is disabled while a failure is looked into.
    passwordInput.current?.focus();
    if (isRemoved) setDone('passwordRemoved');
  };

  const copy = async () => {
    setError(null);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      return setError({ at: 'link', text: t('linkCopyFailed') });
    }
    setCopied(true);
    clearTimeout(copiedTimer.current ?? undefined);
    copiedTimer.current = setTimeout(() => setCopied(false), 2000);
  };

  const errorAt = (at: Place) =>
    error?.at === at ? (
      <p role="alert" className={styles.error}>
        {error.text}
      </p>
    ) : null;

  const stateKey = !sharing?.isPublic
    ? 'shareStatePrivate'
    : sharing.hasSharePassword
      ? 'shareStatePublicLocked'
      : 'shareStatePublic';

  return (
    <Dialog
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      isDismissable={!password}
      title={t('modalShareTitle')}
      closeLabel={t('close')}
      actions={
        <Button variant="text" onPress={onClose}>
          {t('close')}
        </Button>
      }
    >
      <div className={styles.fields}>
        <p className={styles.path}>
          <strong>{doc.title}</strong>
        </p>
        <p className={styles.note}>{t('modalShareSubtitle')}</p>

        {check === 'checking' || saving === 'public' ? (
          <div>
            <LinearProgress aria-label={t(saving ? 'shareSaving' : 'shareChecking')} />
            <p className={styles.note}>{t(saving ? 'shareSaving' : 'shareChecking')}</p>
          </div>
        ) : null}
        {check === 'failed' ? (
          <div className={styles.fields}>
            {errorAt('public') ?? errorAt('password')}
            <p role="alert" className={styles.error}>
              {t('shareCheckFailed')}
            </p>
            <div>
              <Button
                variant="tonal"
                onPress={() => {
                  setError(null);
                  recheck();
                }}
              >
                {t('shareRetry')}
              </Button>
            </div>
          </div>
        ) : null}

        {sharing && check !== 'failed' ? (
          <>
            <p role="status" className={styles.row}>
              {sharing.isPublic ? <Globe size={20} aria-hidden="true" /> : <Lock size={20} aria-hidden="true" />}
              {t(stateKey)}
            </p>
            <div>
              <Switch
                ref={publicSwitch}
                isSelected={sharing.isPublic}
                isReadOnly={isLocked}
                isDisabled={isBlocked}
                aria-describedby={isBlocked ? confirmReason : undefined}
                autoFocus
                onChange={(isPublic) => void save('public', { isPublic })}
              >
                {t('sharePublicToggle')}
              </Switch>
              {isBlocked ? (
                <div className={styles.row}>
                  <p id={confirmReason} className={styles.note}>
                    {t('shareConfirmEmail')}
                  </p>
                  <LinkButton
                    ref={confirmLink}
                    variant="text"
                    href={verifyEmailPath(`${window.location.pathname}${window.location.search}`)}
                  >
                    {t('shareConfirmEmailLink')}
                  </LinkButton>
                </div>
              ) : null}
              {errorAt('public')}
            </div>

            {sharing.isPublic ? (
              <div className={styles.fields}>
                <TextField
                  label={t('shareLinkLabel')}
                  value={url}
                  isReadOnly
                  onFocus={(event) => (event.target as HTMLInputElement).select?.()}
                />
                <div className={styles.row}>
                  <Button
                    variant="tonal"
                    icon={isCopied ? <Check /> : <Copy />}
                    onPress={() => void copy()}
                  >
                    {isCopied ? t('copied') : t('copyShareLink')}
                  </Button>
                  <span role="status" className={styles.visuallyHidden}>
                    {isCopied ? t('linkCopied') : ''}
                  </span>
                </div>
                {errorAt('link')}
              </div>
            ) : null}

            <form autoComplete="off" className={styles.fields} onSubmit={(event) => void savePassword(event)}>
              <p className={styles.note}>{t(sharing.hasSharePassword ? 'shareHasPassword' : 'shareNoPassword')}</p>
              <TextField
                label={t('sharePasswordLabel')}
                type="password"
                name="share-access-code"
                autoComplete="new-password"
                isReadOnly={!isPasswordUnlocked}
                onFocus={() => setPasswordUnlocked(true)}
                inputRef={setPasswordInput}
                value={password}
                onChange={(value) => {
                  setPassword(value);
                  setError(null);
                  setDone(null);
                }}
                errorMessage={error?.at === 'password' ? error.text : undefined}
                supportingText={t('sharePasswordHint')}
              />
              <div className={styles.row}>
                <Button type="submit" variant="tonal" isLoading={saving === 'password'}>
                  {t('savePassword')}
                </Button>
                {sharing.hasSharePassword ? (
                  <Button
                    variant="text"
                    // Not while it runs itself: a disabled button would drop the focus.
                    isDisabled={saving !== 'removal' && isLocked}
                    isLoading={saving === 'removal'}
                    onPress={() => void removePassword()}
                  >
                    {t('removePassword')}
                  </Button>
                ) : null}
              </div>
              <p role="status" className={styles.note}>
                {done ? t(done) : ''}
              </p>
            </form>
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
