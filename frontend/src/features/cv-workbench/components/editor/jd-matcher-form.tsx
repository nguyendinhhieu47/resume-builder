'use client';

import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import { RotateCcw } from 'lucide-react';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { useJdClear } from '../analyzer/use-jd-clear';
import styles from './jd-matcher-form.module.css';

type JdMatcherFormProps = Pick<UseCvBuilderReturn, 'targetJd' | 'setTargetJd'>;

/**
 * The job description this CV is aimed at. Every keystroke goes to the builder, which outlives the
 * panel, so closing it loses nothing.
 */
export function JdMatcherForm({ targetJd, setTargetJd }: JdMatcherFormProps) {
  const t = useTranslations('workbench.check');
  const clearJd = useJdClear({ targetJd, setTargetJd });
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  const clear = () => {
    clearJd();
    // The button goes away with the text.
    fieldRef.current?.focus();
  };

  return (
    <div className={styles.form}>
      <TextField
        multiline
        rows={6}
        variant="outlined"
        className={styles.field}
        inputRef={fieldRef}
        label={t('jdLabel')}
        placeholder={t('jdPlaceholder')}
        supportingText={t('jdPrivacy')}
        value={targetJd}
        onChange={setTargetJd}
      />
      {targetJd !== '' ? (
        <Button variant="text" icon={<RotateCcw />} className={styles.clear} onPress={clear}>
          {t('jdClear')}
        </Button>
      ) : null}
    </div>
  );
}
