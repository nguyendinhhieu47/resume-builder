'use client';

import { useEffect, useRef, type Ref } from 'react';
import { useTranslations } from 'next-intl';
import { Search, X } from 'lucide-react';

// The stylesheets only: the components bring React Aria, which the public page does not load.
import fieldStyles from '@/components/field/field.module.css';
import { NativeIconButton } from '@/components/native-icon-button';
import segmentStyles from '@/components/segmented-button/segmented-button.module.css';
import { cx } from '@/lib/cx';

import { TEMPLATE_STYLE_FILTERS, type TemplateStyleFilter } from '../../lib/template-filter';
import styles from './template-tools.module.css';

interface TemplateSearchProps {
  ref: Ref<HTMLInputElement>;
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
}

export function TemplateSearch({ ref, value, onChange, onClear }: TemplateSearchProps) {
  const t = useTranslations('editorial.templates');

  return (
    <div className={cx(fieldStyles.field, fieldStyles.outlined, fieldStyles.hideLabel, styles.search)}>
      <div className={fieldStyles.container}>
        <label className={styles.searchLabel}>
          <span className={fieldStyles.icon} aria-hidden="true">
            <Search />
          </span>
          <span className={fieldStyles.control}>
            <input
              ref={ref}
              type="search"
              className={fieldStyles.input}
              placeholder={t('searchPlaceholder')}
              autoComplete="off"
              spellCheck="false"
              value={value}
              onChange={(event) => onChange(event.target.value)}
            />
            <span className={fieldStyles.label}>{t('searchPlaceholder')}</span>
          </span>
        </label>
        {value ? (
          <span className={fieldStyles.trailing}>
            <NativeIconButton aria-label={t('clearSearch')} onClick={onClear}>
              <X />
            </NativeIconButton>
          </span>
        ) : null}
      </div>
    </div>
  );
}

const FILTER_LABELS = {
  all: 'catAll',
  'ats-standard': 'catAtsStandard',
  modern: 'catModern',
  creative: 'catCreative',
  engineering: 'catEngineering',
  executive: 'catExecutive',
  photo: 'catPhoto',
} as const satisfies Record<TemplateStyleFilter, string>;

interface TemplateFilterProps {
  value: TemplateStyleFilter;
  onChange: (value: TemplateStyleFilter) => void;
  counts: Record<TemplateStyleFilter, number>;
}

/** Looks like a SegmentedButton, but wraps where there is room for more rows. */
export function TemplateFilter({ value, onChange, counts }: TemplateFilterProps) {
  const t = useTranslations('editorial.templates');
  const rowRef = useRef<HTMLDivElement>(null);

  // Where the row scrolls sideways, the chosen style is in view, also when the URL chose it.
  useEffect(() => {
    const row = rowRef.current;
    const chosen = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && chosen) row.scrollLeft = chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
  }, [value]);

  return (
    <div ref={rowRef} role="group" aria-label={t('filterLabel')} className={cx(segmentStyles.group, styles.filters)}>
      {TEMPLATE_STYLE_FILTERS.map((style) => (
        <button
          key={style}
          type="button"
          data-native=""
          data-selected={style === value || undefined}
          aria-pressed={style === value}
          className={segmentStyles.segment}
          onClick={() => onChange(style)}
        >
          <span>
            {t(FILTER_LABELS[style])} <span className={segmentStyles.count}>{counts[style]}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
