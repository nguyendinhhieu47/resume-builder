'use client';

import type { ReactNode } from 'react';
import { Tooltip as AriaTooltip, TooltipTrigger } from 'react-aria-components/Tooltip';

import styles from './tooltip.module.css';

export interface TooltipProps {
  content: string;
  /** The described control: a Button or IconButton (any focusable React Aria element). */
  children: ReactNode;
}

/** A short description on hover and keyboard focus. Touch screens never see it: see RichTooltip. */
export function Tooltip({ content, children }: TooltipProps) {
  return (
    <TooltipTrigger delay={500}>
      {children}
      <AriaTooltip offset={8} className={styles.tooltip}>
        {content}
      </AriaTooltip>
    </TooltipTrigger>
  );
}
