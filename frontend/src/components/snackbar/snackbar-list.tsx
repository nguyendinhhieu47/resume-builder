'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type RefObject,
} from 'react';
import { X } from 'lucide-react';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';

import { createCountdown } from './countdown';
import { snackbars, type QueuedSnackbar } from './snackbar-queue';
import styles from './snackbar.module.css';

export function SnackbarList({ items }: { items: readonly QueuedSnackbar[] }) {
  return items.map((item) => <Snackbar key={item.id} item={item} />);
}

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

/** For a snackbar about to leave the page: focus inside it must not fall to the body. */
function moveFocusOut(element: HTMLElement | null, returnTo: RefObject<HTMLElement | null>) {
  if (!element?.contains(document.activeElement)) return;
  // Where it came from; else an open dialog, which makes the rest of the page inert; else main.
  const targets = [
    returnTo.current,
    document.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]'),
    document.querySelector('main'),
  ];
  for (const target of targets) {
    if (!target?.isConnected) continue;
    if (target.tagName === 'MAIN') target.tabIndex = -1;
    target.focus();
    if (document.activeElement === target) return;
  }
}

function Snackbar({ item }: { item: QueuedSnackbar }) {
  const [isHovered, setHovered] = useState(false);
  const [isFocused, setFocused] = useState(false);
  const isHidden = useSyncExternalStore(subscribeVisibility, () => document.hidden, () => false);
  const element = useRef<HTMLDivElement>(null);
  const countdown = useRef<ReturnType<typeof createCountdown>>(null);
  /** Where focus was before it came in here. */
  const returnTo = useRef<HTMLElement | null>(null);
  // An Undo must not run out unread, unreached or in a background tab.
  const isPaused = isHovered || isFocused || isHidden;

  useEffect(() => {
    const created = createCountdown(item.timeoutMs, () => snackbars.close(item.id));
    countdown.current = created;
    return created.stop;
  }, [item.id, item.timeoutMs]);

  useEffect(() => {
    if (isPaused) countdown.current?.pause();
    else countdown.current?.resume();
  }, [isPaused]);

  // Runs however the snackbar is closed, while it is still in the page.
  useLayoutEffect(() => {
    const node = element.current;
    return () => moveFocusOut(node, returnTo);
  }, []);

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      returnTo.current = event.relatedTarget as HTMLElement | null;
    }
    setFocused(true);
  };

  const dismiss = (action?: () => void) => {
    action?.();
    snackbars.close(item.id);
  };

  return (
    <div
      ref={element}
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
