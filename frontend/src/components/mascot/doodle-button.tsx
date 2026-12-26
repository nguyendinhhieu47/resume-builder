'use client';

import type { ComponentProps } from 'react';

import { cx } from '@/lib/cx';

import { DoodleFrame } from './doodle-frame';
import { doodleFont } from './font';
import styles from './doodle.module.css';

export interface DoodleButtonProps extends Omit<ComponentProps<'button'>, 'style'> {
  /** `go` for what the mascot hopes for, `soft` for the rest. */
  tone?: 'go' | 'soft';
}

/** A button in a hand-drawn box. A plain `<button>`: it loads no React Aria. */
export function DoodleButton({ tone = 'soft', type = 'button', className, children, ...props }: DoodleButtonProps) {
  return (
    <button
      {...props}
      type={type}
      data-tone={tone}
      className={cx(doodleFont.variable, styles.framed, styles.button, className)}
    >
      <DoodleFrame tone={tone} stroke={3} seed={tone === 'go' ? 3 : 8} />
      {children}
    </button>
  );
}
