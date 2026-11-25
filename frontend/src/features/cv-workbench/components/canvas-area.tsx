/**
 * @file canvas-area.tsx
 * @description Leaf Client Component displaying the CV render preview.
 *
 * Renders the CV document structure according to `CvDetail` contract data.
 * Supports Machine X-Ray visualization mode.
 */

'use client';

import React from 'react';

import type { CvDetail } from '@/contracts/cv.contract';

import styles from './canvas-area.module.css';

/**
 * Properties for CanvasArea component.
 */
export interface CanvasAreaProps {
  /** The CV document data to render */
  cv: CvDetail;
  /** Whether the machine X-Ray mode is enabled */
  xrayMode?: boolean;
}

/**
 * CanvasArea component renders an interactive A4 sheet preview with optional X-Ray inspection.
 *
 * @param props - CanvasAreaProps
 * @returns React Client Component
 */
export function CanvasArea({ cv, xrayMode = false }: CanvasAreaProps) {
  const sheetClass = xrayMode
    ? `${styles.sheet} ${styles.xrayActive}`
    : styles.sheet;

  return (
    <div className={styles.canvasContainer}>
      <article className={sheetClass}>
        <div className={styles.watermark}>
          {xrayMode ? '[X-RAY AST INSPECTION]' : '[STANDARD PREVIEW]'}
        </div>

        <header className={styles.headerSection}>
          <h1 className={styles.candidateName}>{cv.content.personalInfo.fullName}</h1>
          <p className={styles.candidateTitle}>{cv.content.personalInfo.title}</p>
        </header>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Summary</h2>
          <p>{cv.content.personalInfo.summary}</p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Experience</h2>
          {cv.content.experience.map((exp) => (
            <div key={exp.id} className={styles.entryItem}>
              <div className={styles.entryHeader}>
                <span className={styles.entryRole}>
                  {exp.position} — {exp.company}
                </span>
                <span className={styles.entryPeriod}>
                  {exp.startDate} – {exp.endDate ?? 'Present'}
                </span>
              </div>
              <ul className={styles.bulletList}>
                {exp.highlights.map((highlight, idx) => (
                  <li key={idx}>{highlight}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </article>
    </div>
  );
}
