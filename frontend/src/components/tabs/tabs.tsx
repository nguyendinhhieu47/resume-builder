'use client';

import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { SelectionIndicator } from 'react-aria-components/SelectionIndicator';
import {
  Tab,
  TabList as AriaTabList,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
  type TabPanelProps as AriaTabPanelProps,
  type TabsProps as AriaTabsProps,
} from 'react-aria-components/Tabs';

import { cx } from '@/lib/cx';

import styles from './tabs.module.css';

export interface TabsProps extends Omit<AriaTabsProps, 'children' | 'className' | 'style' | 'orientation'> {
  ref?: Ref<HTMLDivElement>;
  className?: string;
  children: ReactNode;
}

export function Tabs({ className, ...props }: TabsProps) {
  return <AriaTabs {...props} className={cx(styles.tabs, className)} />;
}

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  count?: number;
  isDisabled?: boolean;
}

export interface TabListProps<T extends string> {
  ref?: Ref<HTMLDivElement>;
  items: Array<TabItem<T>>;
  variant?: 'primary' | 'secondary';
  'aria-label': string;
  className?: string;
}

export function TabList<T extends string>({
  items,
  variant = 'primary',
  'aria-label': ariaLabel,
  className,
  ref,
}: TabListProps<T>) {
  // The indicator gets its transition only after the first frame. Until then React Aria has
  // nothing to animate from; with one, Strict Mode's repeated effects in development leave the
  // indicator offset by however far the page moved while the tabs were mounting.
  const [canSlide, setCanSlide] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setCanSlide(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <AriaTabList
      ref={ref}
      aria-label={ariaLabel}
      className={cx(styles.list, styles[variant], canSlide && styles.slides, className)}
    >
      {items.map((item) => (
        <Tab key={item.id} id={item.id} isDisabled={item.isDisabled} className={styles.tab}>
          {item.icon ? (
            <span className={styles.icon} aria-hidden="true">
              {item.icon}
            </span>
          ) : null}
          {/* The indicator sits in the label for primary tabs, so it is as wide as the text. */}
          <span className={styles.label}>
            {item.label}
            {item.count === undefined ? null : <> <span className={styles.count}>{item.count}</span></>}
            <SelectionIndicator className={styles.indicator} />
          </span>
        </Tab>
      ))}
    </AriaTabList>
  );
}

export interface TabPanelProps extends Omit<AriaTabPanelProps, 'children' | 'className' | 'style'> {
  ref?: Ref<HTMLDivElement>;
  className?: string;
  children: ReactNode;
}

export function TabPanel({ className, ...props }: TabPanelProps) {
  return <AriaTabPanel {...props} className={cx(styles.panel, className)} />;
}
