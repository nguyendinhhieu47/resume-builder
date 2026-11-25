/**
 * @file telemetry-badge.tsx
 * @description Shared UI primitive status badge with a live indicator dot.
 *
 * Domain-agnostic component for showing system statuses, metrics,
 * execution states, and telemetry levels.
 */

import React from 'react';

import styles from './telemetry-badge.module.css';

/**
 * Status variant options for the TelemetryBadge.
 */
export type TelemetryBadgeVariant = 'neutral' | 'success' | 'warning' | 'error' | 'info';

/**
 * Properties for the TelemetryBadge component.
 */
export interface TelemetryBadgeProps {
  /** The text label displayed inside the badge */
  label: string;
  /** Visual severity / status variant */
  variant?: TelemetryBadgeVariant;
  /** Optional secondary value (e.g. latency, count) */
  value?: string | number;
  /** Optional additional CSS class */
  className?: string;
}

/**
 * TelemetryBadge renders a technical status badge with an indicator light.
 *
 * @param props - TelemetryBadgeProps
 * @returns React Server Component element
 */
export function TelemetryBadge({
  label,
  variant = 'neutral',
  value,
  className,
}: TelemetryBadgeProps) {
  const variantClass = getVariantClass(variant);
  const combinedClass = [styles.badge, variantClass, className].filter(Boolean).join(' ');

  return (
    <span className={combinedClass}>
      <span className={styles.indicatorDot} aria-hidden="true" />
      <span>{label}</span>
      {value !== undefined ? <span>[{value}]</span> : null}
    </span>
  );
}

/**
 * Maps variant prop to scoped CSS module class name.
 *
 * @param variant - Status variant
 * @returns Corresponding CSS class name
 */
function getVariantClass(variant: TelemetryBadgeVariant): string {
  switch (variant) {
    case 'success':
      return styles.success;
    case 'warning':
      return styles.warning;
    case 'error':
      return styles.error;
    case 'info':
      return styles.info;
    default:
      return '';
  }
}
