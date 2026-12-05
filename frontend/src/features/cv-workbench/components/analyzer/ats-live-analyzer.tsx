/**
 * @file ats-live-analyzer.tsx
 * @description Real-time ATS compliance & scoring analyzer panel based on 02-ATS-Engine-And-Hybrid-Vector-Pipeline.md
 */

'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  Zap,
  Target,
  Radio,
} from 'lucide-react';
import { InfoTooltip } from '@/components';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { JdMatcherForm } from '../editor/jd-matcher-form';
import styles from './ats-live-analyzer.module.css';

interface AtsLiveAnalyzerProps {
  builder: UseCvBuilderReturn;
}

export function AtsLiveAnalyzer({ builder }: AtsLiveAnalyzerProps) {
  const { atsResult } = builder;
  const { score, status, breakdown, suggestions, warnings, suggestionCodes, warningCodes } = atsResult;
  const [activeTab, setActiveTab] = useState<'jd' | 'audit'>('jd');
  const t = useTranslations('workbench.check');

  const localizedWarnings =
    warningCodes && warningCodes.length > 0
      ? warningCodes.map((code) =>
          code === 'missingName' ? t('warnMissingName') : t('warnMissingEmail')
        )
      : warnings;

  const localizedSuggestions =
    suggestionCodes && suggestionCodes.length > 0
      ? suggestionCodes.map((item) => {
          switch (item.code) {
            case 'lowActionVerbs':
              return t('sugLowActionVerbs', { ratio: item.ratio });
            case 'lowMetrics':
              return t('sugLowMetrics', { ratio: item.ratio });
            case 'lowSkills':
              return t('sugLowSkills');
            case 'missingSummary':
              return t('sugMissingSummary');
            case 'missingJdKeywords':
              return t('sugMissingJdKeywords', { keywords: item.keywords.join(', ') });
          }
        })
      : suggestions;

  const getScoreColor = (val: number) => {
    if (val >= 85) return 'var(--p-status-pass)';
    if (val >= 65) return 'var(--p-status-review)';
    return 'var(--p-status-gap)';
  };

  return (
    <div className={styles.analyzerContainer}>
      {/* Top ATS Score Summary */}
      <div className={styles.scoreBanner}>
        <div className={styles.scoreCircleWrap}>
          <div
            className={styles.scoreNumber}
            style={{ color: getScoreColor(score) }}
          >
            {score}
          </div>
          <div className={styles.scoreDetails}>
            <span className={styles.scoreLabel}>{t('scoreLabel')}</span>
            <span
              className={styles.scoreStatus}
              style={{ color: getScoreColor(score) }}
            >
              {status === 'OPTIMAL' && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <CheckCircle2 size={12} />
                  <span>{t('statusOptimal')}</span>
                </span>
              )}
              {status === 'GOOD' && t('statusGood')}
              {status === 'NEEDS_WORK' && t('statusNeedsWork')}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              className="btn btn--secondary"
              style={{
                fontSize: '11px',
                padding: '3px 8px',
                color: builder.xrayMode ? 'var(--p-status-pass)' : 'inherit',
                borderColor: builder.xrayMode ? 'var(--p-status-pass)' : 'var(--border-primary)',
              }}
              onClick={builder.toggleXray}
              title={t('xrayTitle')}
              id="check-xray-toggle-btn"
            >
              <Radio size={12} />
              <span>{builder.xrayMode ? t('ocrActive') : t('xray')}</span>
            </button>

            <div className="badge badge--neutral" style={{ fontSize: '11px' }}>
              {t('harvardFormat')}
            </div>

            <InfoTooltip
              icon="lightbulb"
              title={t('complianceGuarantee')}
              content={t('complianceDesc')}
              align="right"
            />
          </div>
          <span style={{ fontFamily: 'var(--p-font-mono)', fontSize: '11px', color: 'var(--text-tertiary)' }}>
            {t('keywordMatch')} <strong style={{ color: getScoreColor(breakdown.keywordMatch) }}>{breakdown.keywordMatch}%</strong>
          </span>
        </div>
      </div>

      {/* Sub-Tab Navigation */}
      <div className={styles.subTabBar}>
        <button
          type="button"
          className={`${styles.subTabBtn} ${activeTab === 'jd' ? styles.subTabBtnActive : ''}`}
          onClick={() => setActiveTab('jd')}
        >
          <Target size={13} />
          <span>{t('tabJd')}</span>
        </button>
        <button
          type="button"
          className={`${styles.subTabBtn} ${activeTab === 'audit' ? styles.subTabBtnActive : ''}`}
          onClick={() => setActiveTab('audit')}
        >
          <ShieldCheck size={13} />
          <span>{t('tabAudit')}</span>
        </button>
      </div>

      {/* Tab 1: Target JD Matcher */}
      {activeTab === 'jd' && (
        <div style={{ paddingBottom: '24px' }}>
          <JdMatcherForm builder={builder} embedded />
        </div>
      )}

      {/* Tab 2: Full Parseability Breakdown & Recommendations */}
      {activeTab === 'audit' && (
        <>
          {/* Breakdown Metrics */}
          <div className={styles.metricSection}>
            <div className={styles.metricSectionTitle}>
              <ShieldCheck size={14} style={{ color: 'var(--signal-accent)' }} />
              {t('breakdownTitle')}
            </div>

            {/* Parseability */}
            <div className={styles.metricRow}>
              <div className={styles.metricHeader}>
                <span>{t('ocrParseability')}</span>
                <strong>{breakdown.parseability}%</strong>
              </div>
              <div className={styles.metricBarTrack}>
                <div
                  className={styles.metricBarFill}
                  style={{
                    width: `${breakdown.parseability}%`,
                    backgroundColor: getScoreColor(breakdown.parseability),
                  }}
                />
              </div>
            </div>

            {/* XYZ Formula */}
            <div className={styles.metricRow}>
              <div className={styles.metricHeader}>
                <span>{t('xyzCompliance')}</span>
                <strong>{breakdown.xyzFormula}%</strong>
              </div>
              <div className={styles.metricBarTrack}>
                <div
                  className={styles.metricBarFill}
                  style={{
                    width: `${breakdown.xyzFormula}%`,
                    backgroundColor: getScoreColor(breakdown.xyzFormula),
                  }}
                />
              </div>
            </div>

            {/* Keyword Match */}
            <div className={styles.metricRow}>
              <div className={styles.metricHeader}>
                <span>{t('keywordDensity')}</span>
                <strong>{breakdown.keywordMatch}%</strong>
              </div>
              <div className={styles.metricBarTrack}>
                <div
                  className={styles.metricBarFill}
                  style={{
                    width: `${breakdown.keywordMatch}%`,
                    backgroundColor: getScoreColor(breakdown.keywordMatch),
                  }}
                />
              </div>
            </div>
          </div>

          {/* Warnings & Suggestions */}
          <div className={styles.metricSection}>
            <div className={styles.metricSectionTitle}>
              <Lightbulb size={14} style={{ color: 'var(--signal-accent)' }} />
              {t('recommendationsTitle')} ({localizedWarnings.length + localizedSuggestions.length})
            </div>

            {localizedWarnings.map((warn, idx) => (
              <div
                key={`warn-${idx}`}
                className={`${styles.suggestionCard} ${styles.suggestionCardWarning}`}
              >
                <AlertTriangle
                  size={15}
                  style={{ color: 'var(--p-status-gap)', flexShrink: 0, marginTop: '2px' }}
                />
                <div>
                  <strong style={{ color: 'var(--p-status-gap)' }}>{t('warningPrefix')}</strong>
                  {warn}
                </div>
              </div>
            ))}

            {localizedSuggestions.map((sug, idx) => (
              <div key={`sug-${idx}`} className={styles.suggestionCard}>
                <Zap
                  size={14}
                  style={{ color: 'var(--signal-accent)', flexShrink: 0, marginTop: '2px' }}
                />
                <div>{sug}</div>
              </div>
            ))}

            {localizedWarnings.length === 0 && localizedSuggestions.length === 0 && (
              <div
                className={`${styles.suggestionCard} ${styles.suggestionCardSuccess}`}
              >
                <CheckCircle2
                  size={15}
                  style={{ color: 'var(--p-status-pass)', flexShrink: 0 }}
                />
                <span>
                  {t('allOptimal')}
                </span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
