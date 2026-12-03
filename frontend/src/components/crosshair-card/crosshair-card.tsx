/**
 * @file crosshair-card.tsx
 * @description Shared UI primitive card component with engineering crosshair accents.
 *
 * Domain-agnostic component used across the application to present elevated,
 * structured panels with technical tactile schematic cues (corner '+' markers, dashed header).
 */

import React from 'react';

import styles from './crosshair-card.module.css';

/**
 * Properties for the CrosshairCard component.
 */
export interface CrosshairCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Optional title displayed in the card header with monospace styling */
  title?: string;
  /** Optional technical subtitle or spec code */
  subtitle?: string;
  /** Primary content to render inside the card */
  children: React.ReactNode;
  /** Optional additional CSS class for custom styling hooks */
  className?: string;
  /** Optional right-aligned header slot for badges or actions */
  headerAction?: React.ReactNode;
  /** Visual variant: default (carbon/paper), accent (signal highlight), or sunken */
  variant?: 'default' | 'accent' | 'sunken';
}

/**
 * CrosshairCard component providing a technical, framed card with corner crosshairs.
 *
 * @param props - CrosshairCardProps
 * @returns React Server Component element
 */
export function CrosshairCard({
  title,
  subtitle,
  children,
  className,
  headerAction,
  variant = 'default',
  ...rest
}: CrosshairCardProps) {
  const variantClass =
    variant === 'accent'
      ? styles.variantAccent
      : variant === 'sunken'
        ? styles.variantSunken
        : '';

  const combinedClass = [
    styles.cardContainer,
    'crosshair-card',
    'crosshair-card--marked',
    'prism-rim',
    'prism-rim--focus',
    variantClass,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={combinedClass} {...rest}>
      <span className={styles.cornerTopLeft} aria-hidden="true">+</span>
      <span className={styles.cornerTopRight} aria-hidden="true">+</span>
      <span className={styles.cornerBottomLeft} aria-hidden="true">+</span>
      <span className={styles.cornerBottomRight} aria-hidden="true">+</span>

      {title || headerAction ? (
        <header className={styles.header}>
          <div className={styles.headerLeft}>
            {title ? <h3 className={styles.title}>{title}</h3> : null}
            {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
          </div>
          {headerAction ? <div>{headerAction}</div> : null}
        </header>
      ) : null}

      <div className={styles.content}>{children}</div>
    </div>
  );
}
