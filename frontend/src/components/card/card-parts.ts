/**
 * What Card, CardButton and CardLink share. CardButton (components/card-button) and CardLink
 * (components/card-link) import this file and card.module.css directly.
 */

import { cx } from '@/lib/cx';

import styles from './card.module.css';

export type CardVariant = 'filled' | 'elevated' | 'outlined';

export function cardClassName(variant: CardVariant, isInteractive: boolean, className?: string) {
  return cx(styles.card, styles[variant], isInteractive && styles.interactive, className);
}
