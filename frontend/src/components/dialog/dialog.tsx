'use client';

import type { ReactNode, Ref } from 'react';
import { X } from 'lucide-react';
import { Dialog as AriaDialog } from 'react-aria-components/Dialog';
import { Heading } from 'react-aria-components/Heading';
import { Modal, ModalOverlay } from 'react-aria-components/Modal';

import { IconButton } from '@/components/icon-button';
import { cx } from '@/lib/cx';

import styles from './dialog.module.css';
import { useClosesOnBack } from './use-closes-on-back';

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
  /** Whether a press on the scrim closes it. Escape is set apart, by `isKeyboardDismissDisabled`. */
  isDismissable?: boolean;
  /** Leaves Escape without effect, for content that only a button may throw away. */
  isKeyboardDismissDisabled?: boolean;
  /** While what the dialog started cannot be left. */
  isCloseDisabled?: boolean;
  /**
   * The browser's Back closes it, by `onOpenChange`, instead of leaving the page. For a dialog in
   * which something can be typed.
   */
  closesOnBack?: boolean;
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
  isKeyboardDismissDisabled,
  isCloseDisabled,
  closesOnBack = false,
  closeLabel,
  actions,
  children,
  ref,
}: DialogProps & { role: 'dialog' | 'alertdialog' }) {
  useClosesOnBack(isOpen && closesOnBack, () => {
    if (!isCloseDisabled) onOpenChange(false);
  });

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={isDismissable}
      isKeyboardDismissDisabled={isKeyboardDismissDisabled}
      className={cx(styles.scrim, fullScreenOnMobile && styles.fullScreenScrim)}
      data-full-screen-dialog={fullScreenOnMobile || undefined}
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
            <IconButton aria-label={closeLabel} isDisabled={isCloseDisabled} onPress={() => onOpenChange(false)}>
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
