'use client';

import { useEffect, useRef, useState, type FocusEvent } from 'react';
import { X } from 'lucide-react';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';

import { snackbars, type QueuedSnackbar } from './snackbar-queue';
import styles from './snackbar.module.css';

export function SnackbarList({ items }: { items: readonly QueuedSnackbar[] }) {
  return items.map((item) => <Snackbar key={item.id} item={item} />);
}

function Snackbar({ item }: { item: QueuedSnackbar }) {
  const [isHovered, setHovered] = useState(false);
  const [isFocused, setFocused] = useState(false);
  const remaining = useRef(item.timeoutMs);
  /** Where focus was before it came in here. */
  const returnTo = useRef<HTMLElement | null>(null);
  const isPaused = isHovered || isFocused;

  // Pausing keeps what is left of the time; resuming spends that.
  useEffect(() => {
    if (isPaused) return;
    const startedAt = Date.now();
    const timer = setTimeout(() => snackbars.close(item.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - startedAt;
    };
  }, [isPaused, item.id]);

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      returnTo.current = event.relatedTarget as HTMLElement | null;
    }
    setFocused(true);
  };

  const dismiss = (action?: () => void) => {
    // The pressed button is about to go; focus must not be dropped on the body.
    if (isFocused) returnTo.current?.focus();
    action?.();
    snackbars.close(item.id);
  };

  return (
    <div
      className={styles.snackbar}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={onFocus}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <span className={styles.text}>{item.text}</span>
      {item.actionLabel ? (
        <Button variant="text" className={styles.action} onPress={() => dismiss(item.onAction)}>
          {item.actionLabel}
        </Button>
      ) : null}
      <IconButton aria-label={item.closeLabel} className={styles.close} onPress={() => dismiss()}>
        <X />
      </IconButton>
    </div>
  );
}
