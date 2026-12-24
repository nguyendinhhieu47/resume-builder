'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

import styles from './letter-section.module.css';

interface LetterSectionProps {
  icon: ReactNode;
  title: string;
  /** What is inside, for when it is closed. */
  summary: string;
  isInitiallyOpen?: boolean;
  children: ReactNode;
}

/** A part of the letter that opens and closes. */
export function LetterSection({ icon, title, summary, isInitiallyOpen = false, children }: LetterSectionProps) {
  const bodyId = useId();
  const [isOpen, setOpen] = useState(isInitiallyOpen);

  return (
    <section className={styles.section} data-open={isOpen || undefined}>
      <h2 className={styles.heading}>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={isOpen}
          aria-controls={bodyId}
          onClick={() => setOpen(!isOpen)}
        >
          <span className={styles.icon} aria-hidden="true">
            {icon}
          </span>
          <span className={styles.text}>
            <span className={styles.title}>{title}</span>{' '}
            <span className={styles.summary}>{summary}</span>
          </span>
          <ChevronDown className={styles.chevron} aria-hidden="true" />
        </button>
      </h2>
      <div id={bodyId} className={styles.body} hidden={!isOpen}>
        {children}
      </div>
    </section>
  );
}
