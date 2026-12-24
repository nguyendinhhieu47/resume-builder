'use client';

import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';

import { LazyPreviewImage } from '@/components/lazy-preview-image';

import type { CvTemplate } from '../../lib/templates';
import styles from './template-picker-panel.module.css';

interface TemplatePickerCardProps {
  template: CvTemplate;
  name: string;
  bestFor: string;
  isSelected: boolean;
  /** Among the first ones shown, so its picture is loaded at once. */
  isEarly: boolean;
  onChoose: () => void;
  /** The template to show on the sheet without choosing it, or null to show the chosen one. */
  onPreview: (id: string | null) => void;
}

/** A thumbnail that is one toggle button. A mouse resting on it or keyboard focus previews it. */
export function TemplatePickerCard({
  template,
  name,
  bestFor,
  isSelected,
  isEarly,
  onChoose,
  onPreview,
}: TemplatePickerCardProps) {
  const t = useTranslations('editorial.templates');
  const factsId = `picker-facts-${template.id}`;

  return (
    <li className={styles.item}>
      <button
        type="button"
        className={styles.card}
        aria-pressed={isSelected}
        aria-label={name}
        aria-describedby={factsId}
        onClick={onChoose}
        // A finger has no hover: the press that follows chooses the template.
        onPointerEnter={(event) => event.pointerType === 'mouse' && onPreview(template.id)}
        onPointerLeave={() => onPreview(null)}
        onFocus={(event) => event.currentTarget.matches(':focus-visible') && onPreview(template.id)}
        onBlur={() => onPreview(null)}
      >
        <span className={styles.media}>
          <LazyPreviewImage src={template.imageUrl} alt="" eager={isEarly} imgClassName={styles.image} />
          {isSelected ? (
            <span className={styles.check} aria-hidden="true">
              <Check />
            </span>
          ) : null}
        </span>
        <span className={styles.name}>{name}</span>
        <span id={factsId} className={styles.facts}>
          <span>
            {template.columns === 1 ? t('oneCol') : t('twoCol')}
            {template.atsSafe ? ` · ${t('atsShort')}` : null}
          </span>
          <span>{bestFor}</span>
        </span>
      </button>
    </li>
  );
}
