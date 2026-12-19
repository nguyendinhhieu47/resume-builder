'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import styles from './pill-tabs.module.css';

export interface PillTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
}

export interface PillTabsProps<T extends string = string> {
  items: PillTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  size?: 'default' | 'compact';
  className?: string;
}

interface IndicatorRect {
  x: number;
  y: number;
  width: number;
  height: number;
  ready: boolean;
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Reusable segmented pill tabs with a smoothly sliding active indicator.
 */
export function PillTabs<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel = 'Filter categories',
  size = 'default',
  className = '',
}: PillTabsProps<T>) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [animated, setAnimated] = useState(false);

  const [rect, setRect] = useState<IndicatorRect>({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    ready: false,
  });

  const measure = useCallback(() => {
    const activeEl = buttonRefs.current[value];
    if (!activeEl) return;

    setRect((prev) => {
      const next: IndicatorRect = {
        x: activeEl.offsetLeft,
        y: activeEl.offsetTop,
        width: activeEl.offsetWidth,
        height: activeEl.offsetHeight,
        ready: true,
      };
      if (
        prev.ready &&
        prev.x === next.x &&
        prev.y === next.y &&
        prev.width === next.width &&
        prev.height === next.height
      ) {
        return prev;
      }
      return next;
    });
  }, [value]);

  useIsomorphicLayoutEffect(() => {
    measure();
    if (!animated) {
      const id = requestAnimationFrame(() => {
        setAnimated(true);
      });
      return () => cancelAnimationFrame(id);
    }
    return undefined;
  }, [measure, items, animated]);

  useEffect(() => {
    const listEl = listRef.current;
    if (!listEl || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => measure());
    observer.observe(listEl);
    return () => observer.disconnect();
  }, [measure]);

  const isCompact = size === 'compact';

  return (
    <div
      ref={listRef}
      className={`${styles.tablist}${isCompact ? ` ${styles.tablistCompact}` : ''}${className ? ` ${className}` : ''}`}
      role="tablist"
      aria-label={ariaLabel}
      data-indicator-ready={rect.ready ? '' : undefined}
    >
      <span
        aria-hidden="true"
        className={`${styles.indicator} ${animated ? styles.indicatorAnimated : ''}`}
        style={{
          opacity: rect.ready ? 1 : 0,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`,
        }}
      />

      {items.map((item) => {
        const isActive = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              buttonRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`${styles.tab}${isCompact ? ` ${styles.tabCompact}` : ''} ${isActive ? styles.tabActive : ''}`}
            onClick={() => onChange(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
