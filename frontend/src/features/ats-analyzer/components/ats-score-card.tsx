/**
 * @file ats-score-card.tsx
 * @description Leaf Client Component displaying the ATS score breakdown and keyword density.
 *
 * Visualizes the AtsReport contract model inside a tactile schematic CrosshairCard.
 */

'use client';

import React from 'react';

import type { AtsReport } from '@/contracts/ats-report.contract';
import { CrosshairCard } from '@/components';
import { Check, X } from 'lucide-react';

import styles from './ats-score-card.module.css';

/**
 * Properties for AtsScoreCard component.
 */
export interface AtsScoreCardProps {
  /** The analyzed ATS report */
  report: AtsReport;
}

/**
 * AtsScoreCard renders the overall ATS compatibility index and category breakdowns.
 *
 * @param props - AtsScoreCardProps
 * @returns React Client Component
 */
export function AtsScoreCard({ report }: AtsScoreCardProps) {
  return (
    <CrosshairCard
      title="ATS_COMPATIBILITY_INDEX"
      subtitle="AUTOMATED PARSING & KEYWORD DENSITY"
      headerAction={
        <span className="badge badge--emerald" style={{ fontWeight: 700 }}>
          {report.overallScore}% MATCH
        </span>
      }
      className={styles.container}
    >
      <div className={styles.categoryList}>
        <div className={styles.categoryItem}>
          <span className={styles.categoryLabel}>Keywords</span>
          <span className={styles.categoryScore}>{report.categoryScores.keywords}%</span>
        </div>
        <div className={styles.categoryItem}>
          <span className={styles.categoryLabel}>Formatting</span>
          <span className={styles.categoryScore}>{report.categoryScores.formatting}%</span>
        </div>
        <div className={styles.categoryItem}>
          <span className={styles.categoryLabel}>Structure</span>
          <span className={styles.categoryScore}>{report.categoryScores.structure}%</span>
        </div>
        <div className={styles.categoryItem}>
          <span className={styles.categoryLabel}>Readability</span>
          <span className={styles.categoryScore}>{report.categoryScores.readability}%</span>
        </div>
      </div>

      <div className={styles.keywordSection}>
        <h4 className={styles.keywordTitle}>Critical Target Keywords</h4>
        <div className={styles.keywordTags}>
          {report.keywordMatches.map((km) => (
            <span
              key={km.keyword}
              className={`${styles.keywordTag} ${km.found ? styles.found : styles.missing}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              {km.found ? <Check size={11} strokeWidth={2.5} /> : <X size={11} strokeWidth={2.5} />}
              <span>{km.keyword} ({km.frequency})</span>
            </span>
          ))}
        </div>
      </div>
    </CrosshairCard>
  );
}
