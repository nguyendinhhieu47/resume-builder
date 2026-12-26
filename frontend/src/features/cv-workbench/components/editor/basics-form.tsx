'use client';

import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { Check } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { getIndustryCopy } from '@/lib/resume-presets';
import { matchesMediaQuery } from '@/lib/use-media-query';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { countWords, isGoodLength } from '../../lib/word-count';
import { FormField, FormSelect } from './form-field';
import { FormGrid, wideField } from './form-grid';
import { PhotoField } from './photo-field';
import { ProfilesForm } from './profiles-form';
import { useWritingHints } from './writing-hints';
import styles from './basics-form.module.css';

interface BasicsFormProps {
  builder: UseCvBuilderReturn;
  /** Scrolls to the links, which the CV sheet selects by themselves. */
  focusProfiles?: boolean;
}

/** The CV does not say it. Not a value of the contract, which leaves the field out instead. */
const UNSET = 'unset';

const MemoPhotoField = memo(PhotoField);

function WordCount({ text }: { text: string }) {
  const t = useTranslations('workbench.basics');
  const count = countWords(text);
  if (!isGoodLength(count)) return t('wordCount', { count });
  return (
    <span className={styles.goodLength}>
      <Check aria-hidden="true" />
      {t('wordCountGood', { count })}
    </span>
  );
}

/** Who the CV is about: contact details, links, summary and objective. */
export function BasicsForm({ builder, focusProfiles = false }: BasicsFormProps) {
  const { cv, updatePersonalInfo, updateSummary } = builder;
  const locale = useLocale();
  const t = useTranslations('workbench.basics');
  const copy = getIndustryCopy(cv.designConfig?.industry, locale);
  const info = cv.content.personalInfo;
  const summary = info.summary ?? '';
  const objective = info.objective ?? '';
  const summaryHints = useWritingHints(summary, 'summary');
  const summarySupport = useMemo(
    () => (
      <>
        <WordCount text={summary} />
        {summaryHints}
      </>
    ),
    [summary, summaryHints],
  );
  const objectiveCount = useMemo(() => (objective.trim() ? <WordCount text={objective} /> : null), [objective]);
  const genders = useMemo(
    () => [
      { id: UNSET, label: t('genderUnset') },
      { id: 'male', label: t('genderMale') },
      { id: 'female', label: t('genderFemale') },
      { id: 'other', label: t('genderOther') },
    ],
    [t],
  );
  const changePhoto = useCallback((photo: string) => updatePersonalInfo('avatar', photo), [updatePersonalInfo]);
  const linksRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!focusProfiles) return;
    const frame = requestAnimationFrame(() =>
      linksRef.current?.scrollIntoView({
        behavior: matchesMediaQuery('(prefers-reduced-motion: reduce)') ? 'auto' : 'smooth',
        block: 'start',
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [focusProfiles]);

  return (
    <div className={styles.groups}>
      <section className={styles.group}>
        <FormGrid>
          <FormField
            className={wideField}
            autoComplete="name"
            label={t('fullName')}
            placeholder={t('fullNamePlaceholder')}
            value={info.fullName}
            onChange={(value) => updatePersonalInfo('fullName', value)}
          />
          <FormField
            className={wideField}
            autoComplete="organization-title"
            label={t('headline')}
            placeholder={copy.headlinePlaceholder}
            value={info.title}
            onChange={(value) => updatePersonalInfo('title', value)}
          />
          <FormField
            className={wideField}
            type="email"
            autoComplete="email"
            label={t('email')}
            placeholder={t('emailPlaceholder')}
            value={info.email}
            onChange={(value) => updatePersonalInfo('email', value)}
          />
          <FormField
            type="tel"
            autoComplete="tel"
            label={t('phone')}
            placeholder={t('phonePlaceholder')}
            value={info.phone ?? ''}
            onChange={(value) => updatePersonalInfo('phone', value)}
          />
          <FormField
            label={t('location')}
            placeholder={t('locationPlaceholder')}
            value={info.location ?? ''}
            onChange={(value) => updatePersonalInfo('location', value)}
          />
          <FormField
            label={t('dateOfBirth')}
            placeholder={t('dateOfBirthPlaceholder')}
            value={info.dateOfBirth ?? ''}
            onChange={(value) => updatePersonalInfo('dateOfBirth', value)}
          />
          <FormSelect
            label={t('gender')}
            placeholder={t('genderUnset')}
            items={genders}
            selectedKey={info.gender ?? UNSET}
            onSelectionChange={(id) => updatePersonalInfo('gender', id === UNSET ? '' : id)}
          />
          <FormField
            className={wideField}
            type="url"
            autoComplete="url"
            label={t('website')}
            placeholder={t('websitePlaceholder')}
            value={info.website ?? ''}
            onChange={(value) => updatePersonalInfo('website', value)}
          />
        </FormGrid>
        <MemoPhotoField
          photo={info.avatar ?? ''}
          shape={cv.designConfig?.avatarShape}
          onChange={changePhoto}
        />
      </section>

      <section ref={linksRef} className={styles.group}>
        <ProfilesForm builder={builder} />
      </section>

      <section className={styles.group}>
        <FormGrid>
          <FormField
            className={wideField}
            multiline
            rows={5}
            label={t('summary')}
            placeholder={copy.summaryPlaceholder}
            supportingText={summarySupport}
            value={summary}
            onChange={updateSummary}
          />
          <FormField
            className={wideField}
            multiline
            rows={3}
            label={t('objective')}
            placeholder={t('objectivePlaceholder')}
            supportingText={objectiveCount}
            value={objective}
            onChange={(value) => updatePersonalInfo('objective', value)}
          />
        </FormGrid>
      </section>
    </div>
  );
}
