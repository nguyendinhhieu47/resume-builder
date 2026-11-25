/**
 * @file profiles-form.tsx
 * @description Form editor for online/social profiles (LinkedIn, GitHub, Portfolio, Twitter, etc.) with i18n support.
 */

'use client';

import React from 'react';
import { Plus, Trash2, Eye, EyeOff, Globe } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor.module.css';

interface ProfilesFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
}

const COMMON_NETWORKS = [
  'LinkedIn',
  'GitHub',
  'Portfolio',
  'Twitter / X',
  'GitLab',
  'LeetCode',
  'Medium',
  'Stack Overflow',
  'Kaggle',
  'Substack',
];

export function ProfilesForm({ builder, embedded = false }: ProfilesFormProps) {
  const { cv, addProfile, updateProfile, removeProfile, toggleProfileVisibility } = builder;
  const t = useTranslations('workbench.profiles');
  const profiles = cv.content.profiles || [];

  const content = (
    <>
      {!embedded && (
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>{t('sectionTitle')}</h3>
            <p className={styles.sectionDesc}>
              {t('sectionDesc')}
            </p>
          </div>
          <button type="button" className="btn btn--secondary" onClick={addProfile}>
            <Plus size={14} /> {t('addProfile')}
          </button>
        </div>
      )}

      {profiles.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-tertiary)' }}>
          <p>{t('emptyProfiles')}</p>
          <button type="button" className="btn btn--primary" onClick={addProfile}>
            <Plus size={14} /> {t('addFirstProfile')}
          </button>
        </div>
      ) : null}

      {profiles.map((prof, idx) => {
        const isHidden = Boolean(prof.hidden);

        return (
          <div
            key={prof.id}
            className={`${styles.entryCard} ${isHidden ? styles.entryCardHidden : ''}`}
          >
            <div className={styles.entryTopBar}>
              <div className={styles.entryHeading}>
                <span>#{idx + 1}</span>
                <Globe size={14} style={{ color: 'var(--text-accent)' }} />
                <span>{prof.network || t('networkDefault')}</span>
                {prof.username ? (
                  <>
                    <span style={{ color: 'var(--text-tertiary)' }}>·</span>
                    <span style={{ color: 'var(--text-secondary)' }}>@{prof.username}</span>
                  </>
                ) : null}
                {isHidden ? (
                  <span className="badge badge--neutral" style={{ fontSize: '10px' }}>
                    {t('hiddenBadge')}
                  </span>
                ) : null}
              </div>

              <div className={styles.entryActions}>
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => toggleProfileVisibility(prof.id)}
                  title={isHidden ? t('includePdf') : t('hidePdf')}
                >
                  {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                  onClick={() => removeProfile(prof.id)}
                  title={t('deleteProfile')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className={styles.formGrid}>
              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('network')}</label>
                <input
                  type="text"
                  className={styles.input}
                  list={`networks-list-${prof.id}`}
                  value={prof.network}
                  onChange={(e) => updateProfile(prof.id, { network: e.target.value })}
                  placeholder={t('networkPlaceholder')}
                />
                <datalist id={`networks-list-${prof.id}`}>
                  {COMMON_NETWORKS.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('username')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={prof.username || ''}
                  onChange={(e) => updateProfile(prof.id, { username: e.target.value })}
                  placeholder={t('usernamePlaceholder')}
                />
              </div>

              <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
                <label className={styles.label}>{t('url')}</label>
                <input
                  type="url"
                  className={styles.input}
                  value={prof.url}
                  onChange={(e) => updateProfile(prof.id, { url: e.target.value })}
                  placeholder={t('urlPlaceholder')}
                />
              </div>
            </div>
          </div>
        );
      })}

      {profiles.length > 0 && (
        <button
          type="button"
          className="btn btn--secondary"
          onClick={addProfile}
          style={{ width: '100%', marginTop: '12px' }}
        >
          <Plus size={14} /> {t('addAnotherProfile')}
        </button>
      )}
    </>
  );

  return <div className={embedded ? styles.embeddedForm : styles.formContainer}>{content}</div>;
}
