'use client';

import { useState } from 'react';
import { Eraser } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { AlertDialog } from '@/components/dialog';

export interface ClearSessionDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onConfirm: () => Promise<void>;
}

/** Asks before everything a guest made is removed from this browser. */
export function ClearSessionDialog({ isOpen, onOpenChange, onConfirm }: ClearSessionDialogProps) {
  const t = useTranslations('common.workspace');
  const tGeneral = useTranslations('common.general');
  const [isClearing, setClearing] = useState(false);

  const confirm = async () => {
    setClearing(true);
    try {
      await onConfirm();
    } finally {
      setClearing(false);
      onOpenChange(false);
    }
  };

  // Once clearing has started it cannot be cancelled, so Escape and the close button wait for it.
  const changeOpen = (nextOpen: boolean) => {
    if (!isClearing) onOpenChange(nextOpen);
  };

  return (
    <AlertDialog
      title={t('clearGuestTitle')}
      icon={<Eraser />}
      size="s"
      isOpen={isOpen}
      onOpenChange={changeOpen}
      closeLabel={t('close')}
      isCloseDisabled={isClearing}
      actions={
        <>
          <Button variant="text" isDisabled={isClearing} onPress={() => onOpenChange(false)}>
            {tGeneral('cancel')}
          </Button>
          <Button icon={<Eraser />} isLoading={isClearing} onPress={() => void confirm()}>
            {t('clearGuestSession')}
          </Button>
        </>
      }
    >
      {t('clearGuestConfirm')}
    </AlertDialog>
  );
}
