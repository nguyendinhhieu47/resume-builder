'use client';

import type { ReactNode, Ref } from 'react';
import { X } from 'lucide-react';
import { Dialog } from 'react-aria-components/Dialog';
import { Heading } from 'react-aria-components/Heading';
import { Modal, ModalOverlay } from 'react-aria-components/Modal';

import { IconButton } from '@/components/icon-button';
import { cx } from '@/lib/cx';

import styles from './sheet.module.css';

export interface SheetProps {
  /** The dialog element. */
  ref?: Ref<HTMLElement>;
  side?: 'bottom' | 'right';
  title: string;
  /** Before the title, such as an avatar. Decoration: screen readers skip it. */
  leading?: ReactNode;
  /** One line under the title. */
  subtitle?: ReactNode;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  closeLabel: string;
  children: ReactNode;
}

/** A modal panel that slides in from an edge. */
export function Sheet({
  side = 'bottom',
  title,
  leading,
  subtitle,
  isOpen,
  onOpenChange,
  closeLabel,
  children,
  ref,
}: SheetProps) {
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable
      className={cx(styles.scrim, styles[side])}
    >
      <Modal className={styles.sheet}>
        <Dialog ref={ref} className={styles.dialog}>
          {side === 'bottom' ? <span className={styles.handle} aria-hidden="true" /> : null}
          <div className={styles.header}>
            {leading ? <span aria-hidden="true">{leading}</span> : null}
            <div className={styles.titles}>
              <Heading slot="title" className={styles.title}>
                {title}
              </Heading>
              {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
            </div>
            <IconButton aria-label={closeLabel} onPress={() => onOpenChange(false)}>
              <X />
            </IconButton>
          </div>
          <div className={styles.content}>{children}</div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
