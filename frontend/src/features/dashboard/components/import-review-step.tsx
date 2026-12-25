'use client';

import { useId, type FormEvent } from 'react';
import { ArrowLeft, CircleAlert, Info } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { TextField } from '@/components/text-field';
import { LOCALE_META } from '@/i18n/locales';
import type { ImportedCvDraft } from '@/lib/cv-import';

import { IMPORT_TITLE_MAX, importSections, leftoverLines } from '../lib/import-draft';
import styles from './import-cv-modal.module.css';

interface ImportReviewStepProps {
  formId: string;
  draft: ImportedCvDraft;
  title: string;
  onTitleChange: (title: string) => void;
  keepLeftovers: boolean;
  onKeepLeftoversChange: (keep: boolean) => void;
  /** Why it could not be imported. */
  error: string | null;
  isSubmitting: boolean;
  /** Whether it was read from pasted text, not from a file. */
  isPasted: boolean;
  /** To the file or the text it was read from. */
  onBack: () => void;
  onSubmit: () => void;
}

const SOURCE_FORMAT_LABELS: Record<ImportedCvDraft['sourceFormat'], string> = {
  'ezcv-json': 'EzCV JSON',
  'ezcv-pdf': 'EzCV PDF',
  'json-resume': 'JSON Resume',
  pdf: 'PDF',
  docx: 'DOCX',
  markdown: 'Markdown',
  text: 'TXT',
};

/** More than this many lines are only counted: a very long text must not stall the dialog. */
const LINES_SHOWN = 100;

export function ImportReviewStep({
  formId,
  draft,
  title,
  onTitleChange,
  keepLeftovers,
  onKeepLeftoversChange,
  error,
  isSubmitting,
  isPasted,
  onBack,
  onSubmit,
}: ImportReviewStepProps) {
  const t = useTranslations('workspace.dashboard');
  const leftoversId = useId();
  const { personalInfo } = draft.content;
  const sections = importSections(draft.content);
  const leftovers = leftoverLines(draft);
  const contact = [personalInfo.title, personalInfo.email, personalInfo.phone].filter(Boolean);
  const unknownLevels = draft.languagesWithoutLevel ?? [];
  const notes = [
    draft.review?.missingContact ? 'importMissingContact' : null,
    draft.warnings.includes('low_structure') ? 'importLowStructureHint' : null,
    draft.warnings.includes('table') ? 'importTable' : null,
    unknownLevels.length > 0 ? 'importLanguageLevels' : null,
  ].filter((key) => key !== null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form id={formId} className={styles.review} onSubmit={submit}>
      <div>
        <Button variant="text" icon={<ArrowLeft />} isDisabled={isSubmitting} onPress={onBack}>
          {t(isPasted ? 'importEditText' : 'importChangeFile')}
        </Button>
      </div>
      {error ? (
        <p role="alert" className={styles.error} ref={(node) => node?.scrollIntoView({ block: 'nearest' })}>
          <CircleAlert aria-hidden="true" />
          {error}
        </p>
      ) : null}
      <TextField
        label={t('importTitleLabel')}
        placeholder={t('importTitlePlaceholder')}
        value={title}
        onChange={onTitleChange}
        maxLength={IMPORT_TITLE_MAX}
        errorMessage={title.trim() ? undefined : t('titleRequired')}
        isRequired
        autoFocus
      />

      <div className={styles.badges}>
        <Badge>{t('importPreviewHeading')}</Badge>
        <Badge>{SOURCE_FORMAT_LABELS[draft.sourceFormat]}</Badge>
        {draft.sourceFormat === 'ezcv-pdf' ? <Badge>{t('importLosslessBadge')}</Badge> : null}
        <Badge>{LOCALE_META[draft.detectedLanguage].nativeLabel}</Badge>
      </div>

      <div>
        <p className={styles.name}>{personalInfo.fullName || t('importUnnamed')}</p>
        {contact.length > 0 ? <p className={styles.muted}>{contact.join(' · ')}</p> : null}
      </div>

      {sections.length > 0 ? (
        <ul className={styles.sections}>
          {sections.map(({ key, count, preview }) => (
            <li key={key}>
              <span className={styles.sectionName}>{t(key, { count })}</span>
              {preview ? <span className={styles.muted}>{preview}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {notes.map((key) => (
        <p key={key} className={styles.note}>
          <Info aria-hidden="true" />
          {t(key, { languages: unknownLevels.join(', ') })}
        </p>
      ))}

      {leftovers.length > 0 ? (
        <div className={styles.leftovers}>
          <p id={leftoversId} className={styles.sectionName}>{t('importLeftoversTitle', { count: leftovers.length })}</p>
          {/* Scrolls on its own, so it has to be reachable by keyboard. */}
          <ul className={styles.lines} aria-labelledby={leftoversId} tabIndex={0}>
            {leftovers.slice(0, LINES_SHOWN).map((line, index) => (
              <li key={index}>{line}</li>
            ))}
            {leftovers.length > LINES_SHOWN ? (
              <li className={styles.muted}>{t('importMoreLines', { count: leftovers.length - LINES_SHOWN })}</li>
            ) : null}
          </ul>
          <Checkbox isSelected={keepLeftovers} onChange={onKeepLeftoversChange}>
            {t('importKeepLeftovers')}
          </Checkbox>
        </div>
      ) : null}
    </form>
  );
}
