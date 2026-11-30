'use client';

import React from 'react';
import { Info, Lightbulb } from 'lucide-react';
import styles from './info-tooltip.module.css';

export interface InfoTooltipProps {
  title?: string;
  content: React.ReactNode;
  icon?: 'lightbulb' | 'info';
  align?: 'right' | 'left' | 'center';
  side?: 'bottom' | 'top';
  ariaLabel?: string;
}

export function InfoTooltip({
  title,
  content,
  icon = 'lightbulb',
  align = 'right',
  side = 'bottom',
  ariaLabel,
}: InfoTooltipProps) {
  const alignClass =
    align === 'left'
      ? styles.alignLeft
      : align === 'center'
        ? styles.alignCenter
        : styles.alignRight;
  const sideClass = side === 'top' ? styles.sideTop : styles.sideBottom;

  return (
    <span className={styles.triggerWrap}>
      <button
        type="button"
        className={styles.triggerBtn}
        aria-label={ariaLabel || title || 'More info'}
      >
        {icon === 'info' ? <Info size={13} /> : <Lightbulb size={13} />}
      </button>
      <span role="tooltip" className={`${styles.popover} ${sideClass} ${alignClass}`}>
        {title ? <div className={styles.popoverTitle}>{title}</div> : null}
        <span>{content}</span>
      </span>
    </span>
  );
}
