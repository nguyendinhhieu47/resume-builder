'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Languages } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { LOCALE_META, SUPPORTED_LOCALES, type AppLocale } from '@/i18n/locales';
import { useChangeLocale } from '@/i18n/use-change-locale';
import { cx } from '@/lib/cx';
import { useDismiss } from '@/lib/use-dismiss';

import { NativeIconButton } from '../native-icon-button';
import styles from './language-switcher.module.css';
import { nextItemIndex } from './next-item-index';

/** Space kept between the menu and the edge of the window. */
const WINDOW_MARGIN = 12;

export interface LanguageSwitcherProps {
  placement?: 'bottom' | 'top';
  align?: 'right' | 'left';
  /** Draws the button as a row with this class, the current language written out, not as an icon. */
  rowClassName?: string;
  className?: string;
}

/** A menu button for the interface language, without React Aria, for light pages. */
export function LanguageSwitcher({
  placement = 'bottom',
  align = 'right',
  rowClassName,
  className,
}: LanguageSwitcherProps) {
  const t = useTranslations('common.languageSwitcher');
  const { locale, changeLocale } = useChangeLocale();
  const [isOpen, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useDismiss(rootRef, isOpen, () => setOpen(false));

  const items = () => [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];

  // The menu opens on the current language, no taller than the room beside the button.
  useEffect(() => {
    const menu = menuRef.current;
    if (!isOpen || !menu) return;
    const { top, bottom } = menu.getBoundingClientRect();
    const room = placement === 'top' ? bottom : window.innerHeight - top;
    menu.style.maxHeight = `${Math.max(room - WINDOW_MARGIN, 160)}px`;
    menu.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [isOpen, placement]);

  const close = () => {
    triggerRef.current?.focus();
    setOpen(false);
  };

  const choose = (code: AppLocale) => {
    close();
    changeLocale(code);
  };

  const onTriggerKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    setOpen(true);
  };

  const onMenuKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      // Whatever the button sits in (a panel, another menu) stays open, also when it listens on the
      // document, where React listens too.
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      close();
      return;
    }
    if (event.key === 'Tab') {
      // The focus goes on from the button, as if the menu were not there.
      close();
      return;
    }
    const all = items();
    const next = nextItemIndex(event.key, all.indexOf(document.activeElement as HTMLElement), all.length);
    if (next === null) return;
    event.preventDefault();
    all[next].focus();
  };

  const current = LOCALE_META[locale].nativeLabel;
  const trigger = {
    ref: triggerRef,
    'aria-label': t('current', { language: current }),
    'aria-haspopup': 'menu',
    'aria-expanded': isOpen,
    'aria-controls': isOpen ? menuId : undefined,
    onClick: () => setOpen(!isOpen),
    onKeyDown: onTriggerKeyDown,
  } as const;

  return (
    <div ref={rootRef} className={cx(styles.root, className)}>
      {rowClassName ? (
        <button {...trigger} type="button" className={rowClassName}>
          <Languages aria-hidden="true" />
          {current}
          <ChevronDown className={styles.chevron} aria-hidden="true" />
        </button>
      ) : (
        <NativeIconButton {...trigger} title={trigger['aria-label']}>
          <Languages aria-hidden="true" />
        </NativeIconButton>
      )}

      {isOpen ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={t('ariaLabel')}
          // Keeps the focus, and with it the keys, when the edge of the menu is pressed.
          tabIndex={-1}
          className={cx(styles.menu, styles[placement], styles[align])}
          onKeyDown={onMenuKeyDown}
        >
          {SUPPORTED_LOCALES.map((code) => (
            <button
              key={code}
              type="button"
              role="menuitemradio"
              aria-checked={code === locale}
              tabIndex={-1}
              lang={code}
              className={styles.item}
              onClick={() => choose(code)}
            >
              <span className={styles.name}>{LOCALE_META[code].nativeLabel}</span>
              <Check className={styles.check} aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
