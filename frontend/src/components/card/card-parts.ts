/**
 * What Card, CardButton and CardLink share. CardLink (components/card-link) imports this file,
 * not this folder's index, so that it does not load React Aria.
 */

import { cx } from '@/lib/cx';

import styles from './card.module.css';

export type CardVariant = 'filled' | 'elevated' | 'outlined';

export function cardClassName(variant: CardVariant, isInteractive: boolean, className?: string) {
  return cx(styles.card, styles[variant], isInteractive && styles.interactive, className);
}
