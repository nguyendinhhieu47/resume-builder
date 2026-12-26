'use client';

import type { ComponentProps } from 'react';

import { cx } from '@/lib/cx';

import { DoodleFrame, type DoodleFrameProps } from './doodle-frame';
import { doodleFont } from './font';
import styles from './doodle.module.css';

export type DoodleBoxProps = Omit<ComponentProps<'div'>, 'style'> & DoodleFrameProps;

/** A box drawn by hand, light in both themes, with the mascot's handwriting. The caller pads it. */
export function DoodleBox({ tone, stroke, seed, tail, className, children, ...props }: DoodleBoxProps) {
  return (
    <div {...props} data-tone={tone} className={cx(doodleFont.variable, styles.framed, className)}>
      <DoodleFrame tone={tone} stroke={stroke} seed={seed} tail={tail} />
      {children}
    </div>
  );
}
