'use client';

import { Shape } from '@/components/shape';
import type { JobApplication } from '@/contracts/job-tracker.contract';

import { companyInitial, companyShape } from '../lib/board';
import styles from './company-shape.module.css';

/** The company's initial on a shape, in the colours of the nearest `data-status`. Decoration. */
export function CompanyShape({ application, size }: { application: JobApplication; size: 40 | 60 }) {
  return (
    <Shape name={companyShape(application.id)} size={size} className={styles.shape}>
      <span className={size === 60 ? styles.large : styles.small} aria-hidden="true">
        {companyInitial(application.company)}
      </span>
    </Shape>
  );
}
