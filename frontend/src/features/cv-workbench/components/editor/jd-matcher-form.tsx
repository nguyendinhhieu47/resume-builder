'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { RotateCcw } from 'lucide-react';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { useUndoMessage } from '../analyzer/use-undo-message';
import styles from './jd-matcher-form.module.css';

type JdMatcherFormProps = Pick<UseCvBuilderReturn, 'targetJd' | 'setTargetJd'>;

/**
 * The job description this CV is aimed at. Every keystroke goes to the builder, which outlives the
 * panel, so closing it loses nothing.
 */
export function JdMatcherForm({ targetJd, setTargetJd }: JdMatcherFormProps) {
  const t = useTranslations('workbench.check');
  const message = useUndoMessage();
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  // New text: bringing the old one back would write over it.
  useEffect(() => {
    if (targetJd !== '') message.close();
  }, [message, targetJd]);

  const clear = () => {
    setTargetJd('');
    message.show(t('jdCleared'), () => setTargetJd(targetJd));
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
