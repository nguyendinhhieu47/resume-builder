'use client';

import type { ReactNode } from 'react';
import { Dialog, DialogTrigger } from 'react-aria-components/Dialog';
import { Popover as AriaPopover, type PopoverProps as AriaPopoverProps } from 'react-aria-components/Popover';

import styles from './popover.module.css';

export interface PopoverProps {
  /** The button that opens it: a Button or IconButton (any React Aria button), with its own name. */
  trigger: ReactNode;
  placement?: AriaPopoverProps['placement'];
  /** Names the popover. */
  'aria-label': string;
  children: ReactNode;
}

/** A small dialog anchored to its trigger. It closes on Escape and on an outside press. */
export function Popover({ trigger, placement, 'aria-label': ariaLabel, children }: PopoverProps) {
  return (
    <DialogTrigger>
      {trigger}
      <AriaPopover placement={placement} className={styles.surface}>
        <Dialog aria-label={ariaLabel} className={styles.content}>
          {children}
        </Dialog>
      </AriaPopover>
    </DialogTrigger>
  );
}
