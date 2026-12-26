'use client';

import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react';
import { Dialog } from 'react-aria-components/Dialog';
import { Modal, ModalOverlay } from 'react-aria-components/Modal';

import { DoodleBox, Mascot } from '@/components/mascot';
import { cx } from '@/lib/cx';
import { useIsCompactLayout } from '@/lib/use-media-query';

import { isEscapeForGuide } from '../../lib/guide-flow';
import styles from './guide.module.css';

export interface GuideSurfaceProps {
  label: string;
  /** It came by itself: it does not take the focus, and stays beside the mascot on a phone. */
  isGreeting?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** What the mascot says: a bubble beside it, below 900px a sheet from the bottom. */
export function GuideSurface(props: GuideSurfaceProps) {
  const isCompact = useIsCompactLayout();
  return isCompact && !props.isGreeting ? <GuideSheet {...props} /> : <GuideBubble {...props} isCompact={isCompact} />;
}

function GuideSheet({ label, onClose, children }: GuideSurfaceProps) {
  return (
    <ModalOverlay
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      isDismissable
      className={styles.scrim}
    >
      <Modal className={styles.sheet}>
        <Dialog aria-label={label} className={styles.sheetDialog}>
          <Mascot pose="wave" isTalking className={styles.sheetMascot} />
          <DoodleBox tone="paper" stroke={4} seed={5} className={styles.sheetBox}>
            <div className={styles.scroll}>{children}</div>
          </DoodleBox>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

function GuideBubble({
  label,
  isGreeting = false,
  isCompact,
  onClose,
  children,
}: GuideSurfaceProps & { isCompact: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isGreeting) ref.current?.focus({ preventScroll: true });
  }, [isGreeting]);

  const closeOnEscape = useEffectEvent((event: KeyboardEvent) => {
    if (isEscapeForGuide(event)) onClose();
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const handleKeyDown = (event: KeyboardEvent) => {
      // After everybody else, such as a drag that began later and listens here as well.
      timer = setTimeout(() => closeOnEscape(event));
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <DoodleBox
      ref={ref}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      tone="paper"
      stroke={4}
      seed={5}
      tail={isCompact ? 'bottom' : 'left'}
      className={cx(styles.bubble, isCompact ? styles.above : styles.beside)}
    >
      <div className={styles.scroll}>{children}</div>
    </DoodleBox>
  );
}
