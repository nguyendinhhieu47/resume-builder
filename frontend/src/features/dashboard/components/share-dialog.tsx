'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import type { StoredDocumentRecord } from '@/lib/workspace-store';

import { publicPath } from '../lib/document-links';
import styles from './legacy-dialogs.module.css';

interface ShareDialogProps {
  doc: StoredDocumentRecord;
  /** In the link of a document that carries no owner. */
  username: string;
  onClose: () => void;
  /** Resolves to the stored document, or `null` when the page is being left; throws translated errors. */
  onSave: (
    id: string,
    patch: { isPublic: boolean; sharePassword?: string },
  ) => Promise<StoredDocumentRecord | null>;
}

export function ShareDialog({ doc: openedDoc, username, onClose, onSave }: ShareDialogProps) {
  const t = useTranslations('workspace.dashboard');
  const [doc, setDoc] = useState(openedDoc);
  const [password, setPassword] = useState('');
  const [isPasswordUnlocked, setPasswordUnlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [isCopied, setCopied] = useState(false);
  const path = publicPath(doc, username);
  const url = `${window.location.origin}${path}`;

  const save = async (patch: { isPublic: boolean; sharePassword?: string }): Promise<boolean> => {
    setSaving(true);
    setError(null);
    try {
      const updated = await onSave(doc.id, patch);
      if (updated) setDoc(updated);
      return updated !== null;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('shareFailed'));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(t('linkCopyFailed'));
    }
  };

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="dialog" aria-modal="true">
      <div className={styles.modalCard} onClick={(event) => event.stopPropagation()}>
        <h3 style={{ margin: 0, fontSize: '18px', lineHeight: 1.35 }}>
          {t('modalShareTitle')} — “{doc.title}”
        </h3>
        <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
          {t('modalShareSubtitle')}
        </p>

        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
          <input
            type="checkbox"
            checked={doc.isPublic}
            disabled={isSaving}
            onChange={(event) =>
              void save({
                isPublic: event.target.checked,
                ...(password ? { sharePassword: password } : {}),
              })
            }
          />
          <span>
            {t('sharePublicToggle', { username: doc.ownerUsername || username, slug: doc.slug })}
          </span>
        </label>

        <form
          autoComplete="off"
          style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}
          onSubmit={async (event) => {
            event.preventDefault();
            if (await save({ isPublic: true, sharePassword: password })) setPassword('');
          }}
        >
          <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {t('sharePasswordLabel')}
          </label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="password"
              name="share-access-code"
              autoComplete="new-password"
              readOnly={!isPasswordUnlocked}
              onFocus={() => setPasswordUnlocked(true)}
              onPointerDown={() => setPasswordUnlocked(true)}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              className={styles.input}
              placeholder={t('sharePasswordPlaceholder')}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button type="submit" className="btn btn--secondary" disabled={isSaving}>
              {t('saveShareSettings')}
            </button>
          </div>
        </form>

        {error ? (
          <div role="alert" style={{ fontSize: '12px', color: 'var(--md-sys-color-error)' }}>
            {error}
          </div>
        ) : null}

        {doc.isPublic ? (
          <div style={{ display: 'flex', gap: '8px' }}>
            <input type="text" readOnly className={styles.input} value={url} />
            <button type="button" className="btn btn--primary" onClick={() => void copy()}>
              {isCopied ? t('copied') : t('copyShareLink')}
            </button>
          </div>
        ) : null}

        <div className={styles.modalFooter}>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
}
