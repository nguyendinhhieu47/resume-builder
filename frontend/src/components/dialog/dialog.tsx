'use client';

import type { ReactNode, Ref } from 'react';
import { X } from 'lucide-react';
import { Dialog as AriaDialog } from 'react-aria-components/Dialog';
import { Heading } from 'react-aria-components/Heading';
import { Modal, ModalOverlay } from 'react-aria-components/Modal';

import { IconButton } from '@/components/icon-button';
import { cx } from '@/lib/cx';

import styles from './dialog.module.css';

export type DialogSize = 's' | 'm' | 'l';

export interface DialogProps {
  /** The dialog element. */
  ref?: Ref<HTMLElement>;
  title: string;
  icon?: ReactNode;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  size?: DialogSize;
  /** Fills the screen up to 599px wide. */
  fullScreenOnMobile?: boolean;
  /** Whether a press on the scrim closes it. Escape always does. */
  isDismissable?: boolean;
  closeLabel: string;
  actions?: ReactNode;
  children: ReactNode;
}

export type AlertDialogProps = Omit<DialogProps, 'isDismissable'>;

function BaseDialog({
  role,
  title,
  icon,
  isOpen,
  onOpenChange,
  size = 'm',
  fullScreenOnMobile = false,
  isDismissable = true,
  closeLabel,
  actions,
  children,
  ref,
}: DialogProps & { role: 'dialog' | 'alertdialog' }) {
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={isDismissable}
      className={cx(styles.scrim, fullScreenOnMobile && styles.fullScreenScrim)}
    >
      <Modal className={cx(styles.modal, styles[size], fullScreenOnMobile && styles.fullScreen)}>
        <AriaDialog ref={ref} role={role} className={styles.dialog}>
          <div className={styles.header}>
            {icon ? (
              <span className={styles.icon} aria-hidden="true">
                {icon}
              </span>
            ) : null}
            <Heading slot="title" className={styles.title}>
              {title}
            </Heading>
            <IconButton aria-label={closeLabel} onPress={() => onOpenChange(false)}>
              <X />
            </IconButton>
          </div>
          <div className={styles.content}>{children}</div>
          {actions ? <div className={styles.actions}>{actions}</div> : null}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
}

export function Dialog(props: DialogProps) {
  return <BaseDialog {...props} role="dialog" />;
}

/** For a question that must be answered: a press outside does not close it. */
export function AlertDialog(props: AlertDialogProps) {
  return <BaseDialog {...props} role="alertdialog" isDismissable={false} />;
}
