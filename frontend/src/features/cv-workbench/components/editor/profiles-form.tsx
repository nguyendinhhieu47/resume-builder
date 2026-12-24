/**
 * @file profiles-form.tsx
 * @description Multi-industry Social & Professional Profiles editor (LinkedIn, Behance, Dribbble,
 * Google Scholar, ORCID, Substack, Portfolio, GitHub, etc.) with preset-prioritized quick-add chips.
 */

'use client';

import React, { useMemo } from 'react';
import { Plus, Trash2, Eye, EyeOff, Globe } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { getIndustryPreset } from '@/lib/resume-presets';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor-forms.module.css';

interface ProfilesFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
  /** When set, render only this entry (drill-down detail view). */
  entryId?: string;
}

const ALL_MULTI_INDUSTRY_NETWORKS = [
  'LinkedIn',
  'Portfolio',
  'Behance',
  'Dribbble',
  'Google Scholar',
  'ORCID',
  'ResearchGate',
  'Substack',
  'Medium',
  'GitHub',
  'GitLab',
  'Figma',
  'YouTube',
  'X / Twitter',
  'Instagram',
  'TikTok',
  'Kaggle',
  'Stack Overflow',
  'ArtStation',
];

export function ProfilesForm({ builder, embedded = false, entryId }: ProfilesFormProps) {
  const { cv, addProfile, updateProfile, removeProfile, toggleProfileVisibility } = builder;
  const t = useTranslations('workbench.profiles');
  const profiles = cv.content.profiles || [];

  const preset = getIndustryPreset(cv.designConfig?.industry);
  const orderedNetworks = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const n of [...preset.suggestedNetworks, ...ALL_MULTI_INDUSTRY_NETWORKS]) {
      if (!seen.has(n)) {
        seen.add(n);
        list.push(n);
      }
    }
    return list;
  }, [preset.suggestedNetworks]);

  const existingNetworkNames = new Set(profiles.map((p) => p.network.toLowerCase()));
  const quickSuggestions = preset.suggestedNetworks
    .filter((n) => !existingNetworkNames.has(n.toLowerCase()))
    .slice(0, 5);

  const content = (
    <>
      {!embedded && (
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>{t('sectionTitle')}</h3>
            <p className={styles.sectionDesc}>{t('sectionDesc')}</p>
          </div>
          <button type="button" className="btn btn--secondary" onClick={() => addProfile()}>
            <Plus size={14} /> {t('addProfile')}
          </button>
        </div>
      )}

      {!entryId && quickSuggestions.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '12px',
          }}
        >
          {quickSuggestions.map((net) => (
            <button
              key={net}
              type="button"
              className="btn btn--secondary"
              style={{
                fontSize: '11px',
                padding: '3px 10px',
                height: '26px',
                borderRadius: '9999px',
              }}
              onClick={() => addProfile(net)}
            >
              <Plus size={11} /> {net}
            </button>
          ))}
        </div>
      )}

      {profiles.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-tertiary)' }}>
          <p>{t('emptyProfiles')}</p>
          <button type="button" className="btn btn--primary" onClick={() => addProfile()}>
            <Plus size={14} /> {t('addFirstProfile')}
          </button>
        </div>
      ) : null}

      {profiles.map((prof, idx) => {
        if (entryId && prof.id !== entryId) return null;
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
                  {orderedNetworks.map((n) => (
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
          onClick={() => addProfile()}
          style={{ width: '100%', marginTop: '12px' }}
        >
          <Plus size={14} /> {t('addAnotherProfile')}
        </button>
      )}
    </>
  );

  return <div className={embedded ? styles.embeddedForm : styles.formContainer}>{content}</div>;
}
