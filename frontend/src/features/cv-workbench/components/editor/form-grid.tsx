import type { ReactNode } from 'react';

import styles from './form-grid.module.css';

/** For a field that takes a whole row of the grid. */
export const wideField = styles.wide;

/** The fields of a form: two in a row, or one where the panel is narrow. */
export function FormGrid({ children }: { children: ReactNode }) {
  return <div className={styles.grid}>{children}</div>;
}
