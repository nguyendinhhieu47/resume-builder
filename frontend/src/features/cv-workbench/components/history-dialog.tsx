'use client';

import { useId, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Dialog } from '@/components/dialog';
import { snackbars } from '@/components/snackbar';
import { TextField } from '@/components/text-field';
import type { CvVersionSnapshot } from '@/contracts/cv.contract';
import { formatLocalizedDate, formatLocalizedDateTime } from '@/i18n/locales';

import type { UseCvBuilderReturn } from '../hooks/use-cv-builder';
import { RESUME_TEMPLATES } from '../lib/templates';
import styles from './history-dialog.module.css';

interface HistoryDialogProps {
  builder: Pick<
    UseCvBuilderReturn,
    'versions' | 'legacyVersions' | 'createVersionSnapshot' | 'restoreVersionSnapshot'
  >;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

/** Saves a version of the CV and brings an earlier one back. */
export function HistoryDialog({ builder, isOpen, onOpenChange }: HistoryDialogProps) {
  const { versions, legacyVersions, createVersionSnapshot, restoreVersionSnapshot } = builder;
  const t = useTranslations('workbench.toolbar');
  const locale = useLocale();
  const legacyId = useId();
  const [name, setName] = useState('');
  const [hasFailed, setFailed] = useState(false);

  const save = (event: FormEvent) => {
    event.preventDefault();
    const time = formatLocalizedDate(new Date(), locale, { timeStyle: 'short' });
    const isStored = createVersionSnapshot(name.trim() || t('versionDefaultName', { time }));
    setFailed(!isStored);
    if (isStored) setName('');
  };

  const restore = ({ id, label }: CvVersionSnapshot) => {
    restoreVersionSnapshot(id);
    onOpenChange(false);
    snackbars.add({ text: t('restoredToast', { label }), closeLabel: t('close') });
  };

  const renderVersion = (version: CvVersionSnapshot) => (
    <li key={version.id} className={styles.version}>
      <div className={styles.about}>
        <div className={styles.name}>{version.label}</div>
        <div className={styles.meta}>
          {formatLocalizedDateTime(version.createdAt, locale)} ·{' '}
          {RESUME_TEMPLATES.find(({ id }) => id === version.templateId)?.name ?? version.templateId}
        </div>
      </div>
      <Button
        variant="tonal"
        aria-label={t('restoreVersion', { label: version.label })}
        onPress={() => restore(version)}
      >
        {t('restore')}
      </Button>
    </li>
  );

  return (
    <Dialog
      title={t('versionHistoryTitle')}
      closeLabel={t('close')}
      isOpen={isOpen}
      onOpenChange={(open) => {
        setFailed(false);
        onOpenChange(open);
      }}
      closesOnBack
      fullScreenOnMobile
    >
      <form className={styles.form} onSubmit={save}>
        <TextField
          className={styles.field}
          label={t('versionName')}
          supportingText={t('versionNameHint')}
          errorMessage={hasFailed ? t('saveVersionError') : undefined}
          value={name}
          onChange={(value) => {
            setName(value);
            setFailed(false);
          }}
        />
        <Button type="submit" icon={<Plus />}>
          {t('saveVersion')}
        </Button>
      </form>

      {versions.length > 0 ? (
        <ul className={styles.list}>{versions.map(renderVersion)}</ul>
      ) : (
        <p className={styles.empty}>{t('emptyVersions')}</p>
      )}

      {legacyVersions.length > 0 ? (
        <section aria-labelledby={legacyId}>
          <h3 id={legacyId} className={styles.legacyTitle}>
            {t('legacyVersions')}
          </h3>
          <ul className={styles.list}>{legacyVersions.map(renderVersion)}</ul>
        </section>
      ) : null}
    </Dialog>
  );
}
