import { useMemo } from 'react';
import { useTranslations } from 'next-intl';

import type { SelectItem } from '@/components/select';
import type { LanguageEntry } from '@/contracts/cv.contract';

/** How well somebody can speak a language, in the words of the interface. */
export function useFluencyLevels(): Array<SelectItem<LanguageEntry['fluency']>> {
  const t = useTranslations('workbench.languages');
  return useMemo(
    () => [
      { id: 'native', label: t('fluencyNative') },
      { id: 'fluent', label: t('fluencyFluent') },
      { id: 'professional', label: t('fluencyProfessional') },
      { id: 'intermediate', label: t('fluencyIntermediate') },
      { id: 'elementary', label: t('fluencyElementary') },
    ],
    [t],
  );
}
