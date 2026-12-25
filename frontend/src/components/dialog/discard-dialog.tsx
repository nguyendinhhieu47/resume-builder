'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';

import { AlertDialog } from './dialog';

export interface DiscardDialogProps {
  isOpen: boolean;
  onKeep: () => void;
  onDiscard: () => void;
}

/** Asks before a dialog closes with something typed in it. */
export function DiscardDialog({ isOpen, onKeep, onDiscard }: DiscardDialogProps) {
  const t = useTranslations('common.general');
  return (
    <AlertDialog
      title={t('discardTitle')}
      size="s"
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onKeep();
      }}
      closesOnBack
      closeLabel={t('discardKeep')}
      actions={
        <>
          <Button variant="text" onPress={onDiscard}>
            {t('discardConfirm')}
          </Button>
          <Button autoFocus onPress={onKeep}>
            {t('discardKeep')}
          </Button>
        </>
      }
    >
      {t('discardBody')}
    </AlertDialog>
  );
}
