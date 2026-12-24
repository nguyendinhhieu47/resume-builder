import type { ReactNode } from 'react';

import { Card } from '@/components/card';
import type { DesignConfig } from '@/contracts/cv.contract';
import type { TemplateStyleSpec } from '@/lib/pdf-engine/template-specs';

import type { DesignPatch } from './design-changes';
import styles from './design-panel.module.css';

export interface DesignGroupProps {
  /** Only the values that are set; the others follow the template. */
  design: Partial<DesignConfig>;
  spec: TemplateStyleSpec;
  /** Changes with the same `dragKey` shortly after each other are one undo step. */
  apply: (patch: DesignPatch, dragKey?: string) => void;
}

/** "Follow the template" as a key of a select or segmented button. */
export const AUTO = 'auto';

export function DesignCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className={styles.card}>
      <h3 className={styles.cardTitle}>{title}</h3>
      {children}
    </Card>
  );
}

/** A visible label over a control whose own name is read, not shown. */
export function DesignField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <span className={styles.label} aria-hidden="true">
        {label}
      </span>
      {children}
    </div>
  );
}
