'use client';

import { Info } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { InputChip } from '@/components/chip';
import type { AiChatAttachment, AiFocusContext, AiProvider } from '@/contracts/ai.contract';

import styles from './attachment-chips.module.css';

/** The server hands the AI this much of each file (`backend`, chat attachments). */
const READ_BYTES = 4000;

function fileSize(bytes: number, locale: string): string {
  const isLarge = bytes >= 1024 * 1024;
  const value = isLarge ? bytes / (1024 * 1024) : Math.max(1, bytes / 1024);
  return `${value.toLocaleString(locale, { maximumFractionDigits: isLarge ? 1 : 0 })} ${isLarge ? 'MB' : 'KB'}`;
}

export interface AttachmentChipsProps {
  focusContext: AiFocusContext | null;
  onClearFocusContext: () => void;
  attachments: AiChatAttachment[];
  onRemove: (id: string) => void;
  provider: AiProvider;
  /** Names of files of a question that came back before the page was loaded again. */
  lostFiles: readonly string[];
  onCloseLost: () => void;
}

/** What goes along with the next question: the part of the CV it is about, and files. */
export function AttachmentChips({
  focusContext,
  onClearFocusContext,
  attachments,
  onRemove,
  provider,
  lostFiles,
  onCloseLost,
}: AttachmentChipsProps) {
  const t = useTranslations('workbench.ai');
  const tCommon = useTranslations('common.workspace');
  const locale = useLocale();
  if (!focusContext && attachments.length === 0 && lostFiles.length === 0) return null;

  const focusName = focusContext ? focusContext.label || focusContext.section : '';
  const isLong = attachments.some(({ size }) => size > READ_BYTES);
  const note = attachments.length === 0 ? null : provider === 'builtin' ? 'filesNotRead' : isLong ? 'filesReadInPart' : null;

  return (
    <div className={styles.wrap}>
      <div className={styles.chips}>
        {focusContext ? (
          <InputChip removeLabel={t('removeFocus', { name: focusName })} onRemove={onClearFocusContext}>
            {t('focusOn', { name: focusName })}
          </InputChip>
        ) : null}
        {attachments.map(({ id, name, size }) => (
          <InputChip key={id} removeLabel={t('removeAttachment', { name })} onRemove={() => onRemove(id)}>
            {name} · {fileSize(size, locale)}
          </InputChip>
        ))}
      </div>
      {note ? (
        <p className={styles.note}>
          <Info aria-hidden="true" />
          {t(note)}
        </p>
      ) : null}
      {lostFiles.length > 0 ? (
        <div className={styles.note}>
          <Info aria-hidden="true" />
          <p className={styles.lost}>{t('filesLost', { names: lostFiles.join(', ') })}</p>
          <Button variant="text" size="s" onPress={onCloseLost}>
            {tCommon('close')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
