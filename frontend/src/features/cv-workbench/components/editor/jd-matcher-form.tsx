/**
 * @file jd-matcher-form.tsx
 * @description Semantic Job Description matcher and skill gap detector from 02-ATS-Engine-And-Hybrid-Vector-Pipeline.md
 */

'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Target, CheckCircle2, AlertTriangle, Plus, Sparkles, RotateCcw, Check } from 'lucide-react';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor.module.css';

interface JdMatcherFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
}

const SAMPLE_STAFF_JD = `Staff / Principal Infrastructure Engineer (High-Throughput Systems)
Requirements:
- 7+ years of production experience in Kubernetes, Go, Rust, and microservices architecture.
- Deep expertise in distributed systems, Kafka, Redis, and low-latency database engines (PostgreSQL, ClickHouse).
- Proven track record optimizing high-throughput distributed architectures (>100,000 RPS).
- Experience with zero-downtime CI/CD pipelines, Terraform, Helm, and AWS/GCP cloud environments.
- Strong grounding in observability (Prometheus, OpenTelemetry, Grafana) and incident response.`;

export function JdMatcherForm({ builder, embedded = false }: JdMatcherFormProps) {
  const { targetJd, setTargetJd, atsResult, addSkillKeyword, cv } = builder;
  const t = useTranslations('workbench.check');

  const matchRate = atsResult.breakdown.keywordMatch;
  const matched = atsResult.matchedKeywords;
  const missing = atsResult.missingKeywords;

  // Find a target skill group to append missing keywords into (default to first group or create one)
  const firstSkillGroup = cv.content.skills[0]?.name || cv.content.skills[0]?.id || '';

  const handleQuickAddSkill = (keyword: string) => {
    if (firstSkillGroup) {
      addSkillKeyword(firstSkillGroup, keyword);
    }
  };

  const content = (
    <>
      {!embedded && (
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>
              <Target size={16} style={{ color: 'var(--signal-accent)' }} />
              {t('jobDescTitle')}
            </h3>
            <p className={styles.sectionDesc}>
              {t('jobDescDesc')}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn btn--secondary"
              style={{ fontSize: '11px', padding: '4px 10px' }}
              onClick={() => setTargetJd(SAMPLE_STAFF_JD)}
            >
              <Sparkles size={12} /> {t('sampleJd')}
            </button>
            {targetJd && (
              <button
                type="button"
                className="btn btn--secondary"
                style={{ fontSize: '11px', padding: '4px 10px' }}
                onClick={() => setTargetJd('')}
              >
                <RotateCcw size={12} /> {t('clear')}
              </button>
            )}
          </div>
        </div>
      )}

      <div className={styles.fieldGroup} style={{ marginBottom: '20px' }}>
        <label className={styles.label}>{t('pasteJdLabel')}</label>
        <textarea
          className={styles.textarea}
          style={{ minHeight: '140px', fontFamily: 'var(--p-font-mono)', fontSize: '12px' }}
          value={targetJd}
          placeholder={t('pasteJdPlaceholder')}
          onChange={(e) => setTargetJd(e.target.value)}
        />
      </div>

      {targetJd ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Match Score Summary Card */}
          <div
            style={{
              padding: '16px',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-primary)',
              borderRadius: 'var(--p-radius)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: 'var(--p-font-mono)',
                  fontSize: '11px',
                  textTransform: 'uppercase',
                  color: 'var(--text-tertiary)',
                  marginBottom: '4px',
                }}
              >
                {t('semanticOverlap')}
              </div>
              <div
                style={{
                  fontFamily: 'var(--p-font-display)',
                  fontSize: '28px',
                  fontWeight: 800,
                  color:
                    matchRate >= 80
                      ? 'var(--p-status-pass)'
                      : matchRate >= 50
                      ? 'var(--p-status-review)'
                      : 'var(--p-status-gap)',
                }}
              >
                {matchRate}%
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                {t('matchedKeywords')}: <strong style={{ color: 'var(--p-status-pass)' }}>{matched.length}</strong>
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                {t('missingKeywords')}: <strong style={{ color: 'var(--p-status-gap)' }}>{missing.length}</strong>
              </div>
            </div>
          </div>

          {/* Matched Keywords */}
          <div
            style={{
              padding: '16px',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-primary)',
              borderRadius: 'var(--p-radius)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontFamily: 'var(--p-font-mono)',
                fontSize: '12px',
                fontWeight: 700,
                color: 'var(--p-status-pass)',
                marginBottom: '10px',
              }}
            >
              <CheckCircle2 size={15} /> {t('matchedKeywords')} ({matched.length})
            </div>

            {matched.length === 0 ? (
              <p style={{ fontSize: '12px', color: 'var(--text-tertiary)', margin: 0 }}>
                {t('missingKeywords')}
              </p>
            ) : (
              <div className={styles.tagList}>
                {matched.map((kw, i) => (
                  <span
                    key={i}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 10px',
                      borderRadius: 'var(--p-radius)',
                      fontSize: '11px',
                      fontFamily: 'var(--p-font-mono)',
                      fontWeight: 600,
                      backgroundColor: 'rgba(0, 255, 136, 0.08)',
                      border: '1px solid rgba(0, 255, 136, 0.3)',
                      color: 'var(--p-status-pass)',
                    }}
                  >
                    <Check size={12} strokeWidth={2.5} />
                    <span>{kw}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Skill Gaps (Missing Keywords) */}
          <div
            style={{
              padding: '16px',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-primary)',
              borderRadius: 'var(--p-radius)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontFamily: 'var(--p-font-mono)',
                fontSize: '12px',
                fontWeight: 700,
                color: 'var(--p-status-gap)',
                marginBottom: '10px',
              }}
            >
              <AlertTriangle size={15} /> {t('missingKeywords')} ({missing.length})
            </div>

            <p style={{ fontSize: '11px', color: 'var(--text-tertiary)', margin: '0 0 10px 0' }}>
              {t('jobDescDesc')}
            </p>

            {missing.length === 0 ? (
              <p style={{ fontSize: '12px', color: 'var(--p-status-pass)', margin: 0 }}>
                {t('allMatched')}
              </p>
            ) : (
              <div className={styles.tagList}>
                {missing.map((kw, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleQuickAddSkill(kw)}
                    title={`${t('quickAdd')}: ${kw}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '3px 9px',
                      borderRadius: 'var(--p-radius)',
                      fontSize: '11px',
                      fontFamily: 'var(--p-font-mono)',
                      fontWeight: 500,
                      backgroundColor: 'rgba(255, 79, 0, 0.08)',
                      border: '1px dashed rgba(255, 79, 0, 0.4)',
                      color: 'var(--p-status-gap)',
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={11} /> {kw}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div
          style={{
            padding: '32px 16px',
            textAlign: 'center',
            backgroundColor: 'var(--bg-secondary)',
            border: '1px dashed var(--border-primary)',
            borderRadius: 'var(--p-radius)',
            color: 'var(--text-tertiary)',
          }}
        >
          <Target size={28} style={{ opacity: 0.4, marginBottom: '8px' }} />
          <p style={{ fontSize: '12px', margin: '0 0 12px 0' }}>
            {t('jobDescDesc')}
          </p>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => setTargetJd(SAMPLE_STAFF_JD)}
          >
            {t('sampleJd')}
          </button>
        </div>
      )}
    </>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className={styles.editorContainer}>
      {content}
    </div>
  );
}

