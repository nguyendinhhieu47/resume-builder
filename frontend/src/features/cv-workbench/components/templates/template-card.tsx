'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import type { CvTemplate } from '../../lib/templates';
import styles from './template-card.module.css';

export interface TemplateCardProps {
  template: CvTemplate;
  name: string;
  /** Its details are open. */
  isOpen: boolean;
  /** Among the first ones on the page, so its picture is loaded at once. */
  isEarly: boolean;
  onOpen: (opener: HTMLButtonElement) => void;
  /** The pointer or the focus is on it: opening it is likely. */
  onIntent: () => void;
}

/** The whole card opens the details, through the button in its heading. */
export function TemplateCard({ template, name, isOpen, isEarly, onOpen, onIntent }: TemplateCardProps) {
  const t = useTranslations('editorial.templates');
  const factsId = `template-facts-${template.id}`;

  return (
    <li className={styles.card} data-open={isOpen || undefined}>
      <div className={styles.media}>
        <Image
          src={template.imageUrl}
          alt=""
          width={640}
          height={906}
          sizes="(min-width: 640px) 240px, 40vw"
          loading={isEarly ? 'eager' : 'lazy'}
          className={styles.sheet}
        />
      </div>
      <h2 className={styles.name}>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-describedby={factsId}
          className={styles.open}
          onClick={(event) => onOpen(event.currentTarget)}
          onPointerEnter={onIntent}
          onFocus={onIntent}
        >
          {name}
        </button>
      </h2>
      <p id={factsId} className={styles.facts}>
        {template.columns === 1 ? t('oneCol') : t('twoCol')}
        {template.atsSafe ? ` · ${t('atsShort')}` : null}
      </p>
    </li>
  );
}
