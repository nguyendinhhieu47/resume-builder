/**
 * @file basics-form.tsx
 * @description Unified Form editor for Personal Details, Primary Website/Portfolio, and Summary.
 * Social/professional networks (LinkedIn, Behance, Google Scholar, GitHub, etc.) live cleanly in `ProfilesForm`.
 */

'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Plus, Upload, Trash2 } from 'lucide-react';
import { InfoTooltip } from '@/components';
import { getIndustryCopy } from '@/lib/resume-presets';
import { AvatarUploadError, compressAvatarFile } from '../../lib/avatar-utils';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { ProfilesForm } from './profiles-form';
import styles from './editor.module.css';
import { WritingFindingChips } from './writing-finding-chips';

interface BasicsFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
  focusProfiles?: boolean;
}

export function BasicsForm({
  builder,
  embedded = false,
  focusProfiles = false,
}: BasicsFormProps) {
  const { cv, updatePersonalInfo, updateSummary } = builder;
  const locale = useLocale();
  const t = useTranslations('workbench.basics');
  const tSections = useTranslations('workbench.sections');

  const industryCopy = getIndustryCopy(cv.designConfig?.industry, locale);
  const info = cv.content.personalInfo;
  const summary = info.summary ?? '';
  const wordCount = summary.trim() ? summary.trim().split(/\s+/).length : 0;
  const objective = info.objective ?? '';
  const objectiveWordCount = objective.trim() ? objective.trim().split(/\s+/).length : 0;

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const profilesSectionRef = useRef<HTMLDivElement>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  useEffect(() => {
    if (!focusProfiles) return;
    const id = window.requestAnimationFrame(() => {
      profilesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(id);
  }, [focusProfiles]);

  const profileCount = (cv.content.profiles || []).length;

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    try {
      const dataUrl = await compressAvatarFile(file, 256);
      updatePersonalInfo('avatar', dataUrl);
    } catch (err) {
      if (err instanceof AvatarUploadError) {
        if (err.code === 'unsupportedType') setAvatarError(t('avatarErrorType'));
        else if (err.code === 'tooLarge') setAvatarError(t('avatarErrorSize'));
        else setAvatarError(t('avatarErrorDecode'));
      } else {
        setAvatarError(t('avatarErrorDecode'));
      }
    }
  };

  const content = (
    <div className={styles.formGrid}>
      <div className={`${styles.fieldGroup} ${styles.fullWidth}`}>
        <label className={styles.label}>{t('avatarLabel')}</label>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '10px 12px',
            borderRadius: '10px',
            border: '1px solid var(--border-secondary)',
            background: 'var(--bg-sunken)',
          }}
        >
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: 'none' }}
            onChange={handleAvatarChange}
          />
          {info.avatar ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={info.avatar}
              alt={info.fullName || 'Avatar'}
              width={48}
              height={48}
              style={{
                width: 48,
                height: 48,
                objectFit: 'cover',
                borderRadius:
                  cv.designConfig?.avatarShape === 'square'
                    ? '0px'
                    : cv.designConfig?.avatarShape === 'rounded'
                      ? '8px'
                      : '9999px',
                border: '1px solid var(--border-primary)',
                flexShrink: 0,
              }}
            />
          ) : (
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '9999px',
                border: '1px dashed var(--border-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-tertiary)',
                flexShrink: 0,
              }}
            >
              <Upload size={16} />
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn--secondary"
                style={{ fontSize: '11.5px', padding: '5px 12px' }}
                onClick={() => avatarInputRef.current?.click()}
              >
                <Upload size={12} />
                <span>{info.avatar ? t('avatarChange') : t('avatarUpload')}</span>
              </button>
              {info.avatar ? (
                <button
                  type="button"
                  className="btn btn--ghost"
                  style={{ fontSize: '11.5px', padding: '5px 10px' }}
                  onClick={() => updatePersonalInfo('avatar', '')}
                >
                  <Trash2 size={12} />
                  <span>{t('avatarRemove')}</span>
                </button>
              ) : null}
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', lineHeight: 1.4 }}>
              {t('avatarAtsNote')}
            </span>
            {avatarError ? (
              <span style={{ fontSize: '11px', color: '#dc2626' }}>{avatarError}</span>
            ) : null}
          </div>
        </div>
      </div>
      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('fullName')}</label>
        <input
          type="text"
          className={styles.input}
          value={info.fullName}
          onChange={(e) => updatePersonalInfo('fullName', e.target.value)}
          placeholder={t('fullNamePlaceholder')}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('headline')}</label>
        <input
          type="text"
          className={styles.input}
          value={info.title}
          onChange={(e) => updatePersonalInfo('title', e.target.value)}
          placeholder={industryCopy.headlinePlaceholder}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('email')}</label>
        <input
          type="email"
          className={styles.input}
          value={info.email}
          onChange={(e) => updatePersonalInfo('email', e.target.value)}
          placeholder={t('emailPlaceholder')}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('phone')}</label>
        <input
          type="tel"
          className={styles.input}
          value={info.phone ?? ''}
          onChange={(e) => updatePersonalInfo('phone', e.target.value)}
          placeholder={t('phonePlaceholder')}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('dateOfBirth')}</label>
        <input
          type="text"
          className={styles.input}
          value={info.dateOfBirth ?? ''}
          onChange={(e) => updatePersonalInfo('dateOfBirth', e.target.value)}
          placeholder={t('dateOfBirthPlaceholder')}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('gender')}</label>
        <select
          className={styles.input}
          value={info.gender ?? ''}
          onChange={(e) => updatePersonalInfo('gender', e.target.value)}
        >
          <option value="">{t('genderUnset')}</option>
          <option value="male">{t('genderMale')}</option>
          <option value="female">{t('genderFemale')}</option>
          <option value="other">{t('genderOther')}</option>
        </select>
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('location')}</label>
        <input
          type="text"
          className={styles.input}
          value={info.location ?? ''}
          onChange={(e) => updatePersonalInfo('location', e.target.value)}
          placeholder={t('locationPlaceholder')}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('website')}</label>
        <input
          type="url"
          className={styles.input}
          value={info.website ?? ''}
          onChange={(e) => updatePersonalInfo('website', e.target.value)}
          placeholder={t('websitePlaceholder')}
        />
      </div>

      {/* Unified Social & Profile Links (LinkedIn, GitHub, Portfolio...) */}
      <div
        ref={profilesSectionRef}
        className={`${styles.fieldGroup} ${styles.fullWidth}`}
        style={{
          marginTop: 'var(--p-sp-6)',
          paddingTop: 'var(--p-sp-6)',
          borderTop: '1px solid var(--border-secondary)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            marginBottom: '4px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className={styles.label}>{tSections('profiles')}</span>
            {profileCount > 0 ? (
              <span className="badge badge--neutral" style={{ fontSize: '10px' }}>
                {profileCount}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            className="btn btn--secondary"
            style={{ fontSize: '11px', padding: '3px 10px', height: '26px' }}
            onClick={() => builder.addProfile()}
          >
            <Plus size={12} />
            <span>{tSections('addProfile')}</span>
          </button>
        </div>
        <p style={{ margin: '0 0 10px', fontSize: '11.5px', color: 'var(--text-tertiary)' }}>
          {tSections('profilesDesc')}
        </p>
        <ProfilesForm builder={builder} embedded />
      </div>

      {/* Professional Summary Field */}
      <div className={`${styles.fieldGroup} ${styles.fullWidth}`} style={{ marginTop: 'var(--p-sp-8)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '2px',
          }}
        >
          <label className={styles.label}>{t('summary')}</label>
          <span
            style={{
              fontFamily: 'var(--p-font-mono)',
              fontSize: '11px',
              color:
                wordCount >= 30 && wordCount <= 75
                  ? 'var(--p-status-nominal)'
                  : 'var(--text-tertiary)',
            }}
          >
            {t('wordCount', { count: wordCount })}
          </span>
        </div>
        <textarea
          className={styles.textarea}
          rows={5}
          value={summary}
          onChange={(e) => updateSummary(e.target.value)}
          placeholder={industryCopy.summaryPlaceholder}
        />
        <WritingFindingChips text={summary} field="summary" />
      </div>

      {/* Career Objective Field */}
      <div className={`${styles.fieldGroup} ${styles.fullWidth}`} style={{ marginTop: 'var(--p-sp-4)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '2px',
          }}
        >
          <label className={styles.label}>{t('objective')}</label>
          {objectiveWordCount > 0 ? (
            <span
              style={{
                fontFamily: 'var(--p-font-mono)',
                fontSize: '11px',
                color: 'var(--text-tertiary)',
              }}
            >
              {t('wordCount', { count: objectiveWordCount })}
            </span>
          ) : null}
        </div>
        <textarea
          className={styles.textarea}
          rows={3}
          value={objective}
          onChange={(e) => updatePersonalInfo('objective', e.target.value)}
          placeholder={t('objectivePlaceholder')}
        />
      </div>
    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className={styles.editorContainer}>
      <div className={styles.sectionHeader}>
        <div>
          <h3 className={styles.sectionTitle}>{tSections('basics')}</h3>
          <p className={styles.sectionDesc}>{tSections('basicsDesc')}</p>
        </div>
        <InfoTooltip
          icon="lightbulb"
          title={t('atsTipTitle')}
          content={industryCopy.atsTipBody}
          align="right"
        />
      </div>
      {content}
    </div>
  );
}
