import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';

/**
 * One message with an undo at a time. It closes with the panel: from then on the toolbar's undo is
 * the way back.
 */
export function useUndoMessage() {
  const t = useTranslations('workbench.toolbar');
  const shown = useRef<string | null>(null);

  const close = useCallback(() => {
    if (shown.current) snackbars.close(shown.current);
    shown.current = null;
  }, []);
  const show = useCallback(
    (text: string, onUndo: () => void) => {
      close();
      shown.current = snackbars.add({
        text,
        closeLabel: t('close'),
        actionLabel: t('undo'),
        onAction: onUndo,
      });
    },
    [close, t],
  );
  useEffect(() => close, [close]);

  return useMemo(() => ({ show, close }), [show, close]);
}
