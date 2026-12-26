import type { ReactNode } from 'react';

import styles from './setting-row.module.css';

export interface SettingRowProps {
  /** Labels the row's heading. */
  id: string;
  icon: ReactNode;
  title: string;
  headingLevel?: 'h2' | 'h3';
  isDangerous?: boolean;
  /** What can be done, beside the text while there is room, else below it. */
  action?: ReactNode;
  children: ReactNode;
}

/** One setting: what it is on the left, what can be done on the right. */
export function SettingRow({ id, icon, title, headingLevel: Heading = 'h3', isDangerous, action, children }: SettingRowProps) {
  return (
    <section className={styles.row} aria-labelledby={id}>
      <span className={styles.icon} data-dangerous={isDangerous || undefined} aria-hidden="true">
        {icon}
      </span>
      <div className={styles.body}>
        <div className={styles.text}>
          <Heading id={id} className={styles.title}>
            {title}
          </Heading>
          {children}
        </div>
        {action ? <div className={styles.action}>{action}</div> : null}
      </div>
    </section>
  );
}
