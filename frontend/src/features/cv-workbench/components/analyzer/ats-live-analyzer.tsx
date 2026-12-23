/**
 * @file ats-live-analyzer.tsx
 * @description Unified CV Check Panel combining instant 0ms ATS Rules + optional AI Deep Review
 * with graceful ATS-only fallback, per-issue "Fix with AI", and batch "Auto-fix all".
 */

'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  Zap,
  Target,
  Sparkles,
  Loader2,
  Wand2,
} from 'lucide-react';
import { InfoTooltip } from '@/components';
import type { AiProvider, AiReviewResponse } from '@/contracts/ai.contract';
import { readScopedJson, WORKSPACE_KEYS, writeScopedJson } from '@/lib/workspace-store';
import { getByokKey, migrateLegacyApiKey } from '@/lib/ai/byok-key-store';
import { ensureSession } from '@/lib/auth/ensure-session';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { JdMatcherForm } from '../editor/jd-matcher-form';
import styles from './ats-live-analyzer.module.css';

interface AtsLiveAnalyzerProps {
  builder: UseCvBuilderReturn;
}

interface StoredAiSettings {
  provider?: AiProvider;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
}

/** Reads persisted AI settings and attaches the in-memory BYOK key (migrating any legacy persisted key). */
function readAiConfig(): StoredAiSettings {
  const saved = readScopedJson<StoredAiSettings>(WORKSPACE_KEYS.aiSettings, {});
  const { settings, migrated } = migrateLegacyApiKey(saved);
  if (migrated) writeScopedJson(WORKSPACE_KEYS.aiSettings, settings);
  return { ...settings, apiKey: getByokKey(saved.provider ?? 'builtin') };
}

export function AtsLiveAnalyzer({ builder }: AtsLiveAnalyzerProps) {
  const { atsResult, cv, targetJd, renderedPageCount, askAiWithContext, setViewMode } = builder;
  const { score, status, breakdown, suggestions, warnings, suggestionCodes, warningCodes } = atsResult;
  const [activeTab, setActiveTab] = useState<'jd' | 'audit'>('jd');
  const [aiReview, setAiReview] = useState<AiReviewResponse | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const hasAutoRunRef = useRef(false);

  const locale = useLocale();
  const t = useTranslations('workbench.check');

  const localizedWarnings =
    warningCodes && warningCodes.length > 0
      ? warningCodes.map((code) => ({
          code,
          text: code === 'missingName' ? t('warnMissingName') : t('warnMissingEmail'),
          section: 'personalInfo',
        }))
      : warnings.map((text, idx) => ({ code: `warn-${idx}`, text, section: 'personalInfo' }));

  const aiTextOf = (sug: { text: string; aiText?: string }) => sug.aiText ?? sug.text;

  const localizedSuggestions =
    suggestionCodes && suggestionCodes.length > 0
      ? suggestionCodes.map((item) => {
          switch (item.code) {
            case 'lowActionVerbs':
              return {
                code: item.code,
                section: 'experience',
                text: t('sugLowActionVerbs', { ratio: item.ratio }),
              };
            case 'lowMetrics':
              return {
                code: item.code,
                section: 'experience',
                text: t('sugLowMetrics', { ratio: item.ratio }),
              };
            case 'lowSkills':
              return {
                code: item.code,
                section: 'skills',
                text: t('sugLowSkills'),
              };
            case 'missingSummary':
              return {
                code: item.code,
                section: 'personalInfo',
                text: t('sugMissingSummary'),
              };
            case 'missingJdKeywords':
              return {
                code: item.code,
                section: 'skills',
                text: t('sugMissingJdKeywords', { keywords: item.keywords.join(', ') }),
              };
            case 'wordingIssues': {
              const phrases = [...new Set(item.items.map((i) => `“${i.phrase}”`))].slice(0, 5);
              const text = `${t('sugWordingIssues', { count: item.count })}: ${phrases.join(', ')}`;
              return {
                code: item.code,
                section: item.section,
                text,
                // The AI gets each phrase with its exact field so it edits only those.
                aiText: `${text}\n${item.items.map((i) => `- ${i.path}: "${i.phrase}"`).join('\n')}`,
              };
            }
          }
        })
      : suggestions.map((text, idx) => ({ code: `sug-${idx}`, section: 'experience', text }));

  const runAiReview = useCallback(async () => {
    setReviewLoading(true);
    setReviewError(null);
    const aiCfg = readAiConfig();

    try {
      await ensureSession();
      const res = await fetch('/api/v1/ai/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locale,
          content: cv.content,
          targetJd,
          pageCount: renderedPageCount || 1,
          provider: aiCfg.provider ?? 'builtin',
          apiKey: aiCfg.apiKey ?? '',
          model: aiCfg.model ?? '',
          baseUrl: aiCfg.baseUrl ?? '',
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as AiReviewResponse;
      setAiReview(data);
    } catch {
      setReviewError(t('aiReviewFailed'));
    } finally {
      setReviewLoading(false);
    }
  }, [cv.content, locale, renderedPageCount, t, targetJd]);

  // Auto-run AI review once when switching to Audit tab if external AI is configured
  useEffect(() => {
    if (activeTab !== 'audit' || hasAutoRunRef.current) return;
    const aiCfg = readAiConfig();
    const hasExternalAi =
      (aiCfg.provider === 'openai' || aiCfg.provider === 'gemini') &&
      Boolean(aiCfg.apiKey?.trim()) ||
      aiCfg.provider === 'ollama';

    if (hasExternalAi) {
      hasAutoRunRef.current = true;
      const raf = requestAnimationFrame(() => {
        void runAiReview();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [activeTab, runAiReview]);

  const getScoreColor = (val: number) => {
    if (val >= 85) return 'var(--p-status-nominal)';
    if (val >= 65) return 'var(--p-status-partial)';
    return 'var(--p-status-gap)';
  };

  const displayScore =
    aiReview && aiReview.mode === 'hybrid' ? aiReview.combinedScore : score;

  const aiIssues = aiReview?.mode === 'hybrid' ? aiReview.issues : [];
  const totalFixableCount =
    localizedWarnings.length + localizedSuggestions.length + aiIssues.length;

  const handleAutoFixAll = () => {
    const bullets: string[] = [];
    for (const w of localizedWarnings) {
      bullets.push(`- [${w.section}] ${w.text}`);
    }
    for (const s of localizedSuggestions) {
      bullets.push(`- [${s.section}] ${aiTextOf(s)}`);
    }
    for (const issue of aiIssues) {
      bullets.push(`- [${issue.section || 'cv'}] ${issue.title}: ${issue.message}`);
    }
    const batchPrompt = `${t('autoFixPromptPrefix')}\n${bullets.join('\n')}`;
    askAiWithContext(null, batchPrompt, { autoSend: true });
  };

  return (
    <div className={styles.analyzerContainer}>
      {/* Top Readiness Banner */}
      <div className={styles.scoreBanner}>
        <div className={styles.scoreCircleWrap}>
          <div
            className={styles.scoreNumber}
            style={{ color: getScoreColor(displayScore) }}
          >
            {displayScore}
          </div>
          <div className={styles.scoreDetails}>
            <span className={styles.scoreLabel}>
              {aiReview?.mode === 'hybrid' ? t('hybridScoreLabel') : t('scoreLabel')}
            </span>
            <span
              className={styles.scoreStatus}
              style={{ color: getScoreColor(displayScore) }}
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
            {t('keywordMatch')}{' '}
            <strong style={{ color: getScoreColor(breakdown.keywordMatch) }}>
              {breakdown.keywordMatch}%
            </strong>
            {aiReview?.mode === 'hybrid' && aiReview.aiScore != null ? (
              <>
                {' · '}AI:{' '}
                <strong style={{ color: getScoreColor(aiReview.aiScore) }}>
                  {aiReview.aiScore}
                </strong>
              </>
            ) : null}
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

      {/* Tab 2: Hybrid ATS + AI Review Breakdown */}
      {activeTab === 'audit' && (
        <>
          {/* AI Review Control Bar */}
          <div className={styles.reviewBar}>
            <div className={styles.reviewMeta}>
              <span
                className={`${styles.modeBadge} ${aiReview?.mode === 'hybrid' ? styles.modeBadgeHybrid : ''}`}
              >
                <Sparkles size={11} />
                <span>
                  {aiReview?.mode === 'hybrid' ? t('modeHybrid') : t('modeAtsOnly')}
                </span>
              </span>
            </div>

            <div className={styles.reviewActions}>
              <button
                type="button"
                className={styles.reviewBtn}
                disabled={reviewLoading}
                onClick={() => void runAiReview()}
              >
                {reviewLoading ? (
                  <Loader2 size={12} className={styles.spinIcon} />
                ) : (
                  <Sparkles size={12} />
                )}
                <span>{reviewLoading ? t('runningAiReview') : t('runAiReview')}</span>
              </button>

              {totalFixableCount > 0 ? (
                <button
                  type="button"
                  className={`${styles.autoFixBtn} prism-rim`}
                  onClick={handleAutoFixAll}
                >
                  <Wand2 size={12} />
                  <span>{t('autoFixAll')}</span>
                </button>
              ) : null}
            </div>
          </div>

          {reviewError ? (
            <div className={`${styles.suggestionCard} ${styles.suggestionCardWarning}`}>
              <AlertTriangle size={14} style={{ color: 'var(--p-status-gap)', flexShrink: 0 }} />
              <span>{reviewError}</span>
            </div>
          ) : null}

          {aiReview?.mode === 'ats_only' ? (
            <div className={styles.atsOnlyNotice}>
              <span>{t('atsOnlyHint')}</span>
              <button
                type="button"
                className={styles.reviewBtn}
                onClick={() => setViewMode('ai')}
              >
                {t('configureAiBtn')}
              </button>
            </div>
          ) : null}

          {aiReview?.mode === 'hybrid' && (aiReview.summary || aiReview.strengths.length > 0) ? (
            <div className={styles.aiSummaryCard}>
              <div className={styles.metricSectionTitle} style={{ marginBottom: 2 }}>
                <Sparkles size={13} />
                <span>{t('aiReviewSummaryTitle')}</span>
              </div>
              {aiReview.summary ? (
                <p className={styles.aiSummaryText}>{aiReview.summary}</p>
              ) : null}
              {aiReview.strengths.length > 0 ? (
                <div className={styles.strengthsRow}>
                  {aiReview.strengths.map((str, i) => (
                    <span key={i} className={styles.strengthChip}>
                      <CheckCircle2 size={11} />
                      <span>{str}</span>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Breakdown Metrics */}
          <div className={styles.metricSection}>
            <div className={styles.metricSectionTitle}>
              <ShieldCheck size={14} style={{ color: 'var(--signal-accent)' }} />
              {t('breakdownTitle')}
            </div>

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

          {/* Combined AI Issues + ATS Warnings & Suggestions */}
          <div className={styles.metricSection}>
            <div className={styles.metricSectionTitle}>
              <Lightbulb size={14} style={{ color: 'var(--signal-accent)' }} />
              {t('recommendationsTitle')} ({totalFixableCount})
            </div>

            {aiIssues.map((issue) => (
              <div
                key={issue.id}
                className={`${styles.suggestionCard} ${issue.severity === 'critical' ? styles.suggestionCardWarning : ''}`}
              >
                <Sparkles
                  size={14}
                  style={{
                    color:
                      issue.severity === 'critical'
                        ? 'var(--p-status-gap)'
                        : 'var(--signal-accent)',
                    flexShrink: 0,
                    marginTop: '2px',
                  }}
                />
                <div className={styles.suggestionBody}>
                  <div className={styles.issueHeader}>
                    <span className={styles.issueTitle}>{issue.title}</span>
                    {issue.section ? (
                      <span className={styles.issueSection}>@{issue.section}</span>
                    ) : null}
                  </div>
                  <div>{issue.message}</div>
                  <button
                    type="button"
                    className={styles.fixWithAiBtn}
                    onClick={() =>
                      askAiWithContext(
                        issue.section
                          ? { section: issue.section, label: issue.title, text: issue.message }
                          : null,
                        issue.fixPrompt || issue.message,
                        { autoSend: true }
                      )
                    }
                  >
                    <Sparkles size={11} />
                    <span>{t('fixWithAi')}</span>
                  </button>
                </div>
              </div>
            ))}

            {localizedWarnings.map((warn) => (
              <div
                key={warn.code}
                className={`${styles.suggestionCard} ${styles.suggestionCardWarning}`}
              >
                <AlertTriangle
                  size={15}
                  style={{ color: 'var(--p-status-gap)', flexShrink: 0, marginTop: '2px' }}
                />
                <div className={styles.suggestionBody}>
                  <div>
                    <strong style={{ color: 'var(--p-status-gap)' }}>{t('warningPrefix')}</strong>
                    {warn.text}
                  </div>
                  <button
                    type="button"
                    className={styles.fixWithAiBtn}
                    onClick={() =>
                      askAiWithContext(
                        { section: warn.section, label: warn.section, text: warn.text },
                        warn.text,
                        { autoSend: true }
                      )
                    }
                  >
                    <Sparkles size={11} />
                    <span>{t('fixWithAi')}</span>
                  </button>
                </div>
              </div>
            ))}

            {localizedSuggestions.map((sug) => (
              <div key={sug.code} className={styles.suggestionCard}>
                <Zap
                  size={14}
                  style={{ color: 'var(--signal-accent)', flexShrink: 0, marginTop: '2px' }}
                />
                <div className={styles.suggestionBody}>
                  <div>{sug.text}</div>
                  <button
                    type="button"
                    className={styles.fixWithAiBtn}
                    onClick={() =>
                      askAiWithContext(
                        { section: sug.section, label: sug.section, text: aiTextOf(sug) },
                        aiTextOf(sug),
                        { autoSend: true }
                      )
                    }
                  >
                    <Sparkles size={11} />
                    <span>{t('fixWithAi')}</span>
                  </button>
                </div>
              </div>
            ))}

            {totalFixableCount === 0 && (
              <div className={`${styles.suggestionCard} ${styles.suggestionCardSuccess}`}>
                <CheckCircle2
                  size={15}
                  style={{ color: 'var(--p-status-nominal)', flexShrink: 0 }}
                />
                <span>{t('allOptimal')}</span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
