import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Chip } from '@/components/chip';

import styles from './keyword-chips.module.css';

export interface KeywordChipsProps {
  keywords: string[];
  onAdd: (keyword: string) => void;
}

/** Keywords the CV lacks; pressing one adds it. */
export function KeywordChips({ keywords, onAdd }: KeywordChipsProps) {
  const t = useTranslations('workbench.check');
  return (
    <ul className={styles.list}>
      {keywords.map((keyword) => (
        <li key={keyword}>
          <Chip
            icon={<Plus />}
            className={styles.chip}
            aria-label={t('addKeyword', { keyword })}
            data-keyword-chip=""
            onPress={() => onAdd(keyword)}
          >
            {keyword}
          </Chip>
        </li>
      ))}
    </ul>
  );
}
