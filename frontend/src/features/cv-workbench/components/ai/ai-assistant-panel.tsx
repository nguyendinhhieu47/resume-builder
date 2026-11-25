'use client';

import React, { useState, useEffect } from 'react';
import { Sparkles, Check, X } from 'lucide-react';
import type { AiProvider } from '@/contracts/ai.contract';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './ai-assistant-panel.module.css';

interface AiAssistantPanelProps {
  builder: UseCvBuilderReturn;
}

const AI_SETTINGS_KEY = 'ezcv_ai_settings_v1';

export function AiAssistantPanel({ builder }: AiAssistantPanelProps) {
  const { cv, targetJd, setTargetJd, updateSummary, updateExperience } = builder;

  const [provider, setProvider] = useState<AiProvider>('builtin');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [summarySuggestion, setSummarySuggestion] = useState<string | null>(null);
  const [bulletSuggestions, setBulletSuggestions] = useState<Record<string, string[]>>({});

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem(AI_SETTINGS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.provider) setProvider(parsed.provider);
          if (parsed.apiKey) setApiKey(parsed.apiKey);
          if (parsed.model) setModel(parsed.model);
        }
      } catch {
        // ignore
      }
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const persistSettings = (nextProvider: AiProvider, nextKey: string, nextModel: string) => {
    setProvider(nextProvider);
    setApiKey(nextKey);
    setModel(nextModel);
    try {
      localStorage.setItem(
        AI_SETTINGS_KEY,
        JSON.stringify({ provider: nextProvider, apiKey: nextKey, model: nextModel })
      );
    } catch {
      // ignore
    }
  };

  const callAssist = async (action: 'improve_bullet' | 'tailor_summary', text: string) => {
    try {
      const res = await fetch('/api/proxy/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          text,
          jobDescription: targetJd,
          roleTitle: cv.content.personalInfo.title,
          candidateName: cv.content.personalInfo.fullName,
          provider,
          apiKey,
          model,
        }),
      });
      if (res.ok) {
        return (await res.json()) as { result: string; variants?: string[] };
      }
    } catch {
      // Offline client fallback
    }
    const trimmed = text.replace(/^[-•*]\s*/, '').replace(/\.$/, '');
    if (action === 'tailor_summary') {
      const out = `Results-oriented ${cv.content.personalInfo.title || 'Software Engineer'} with proven impact in ${trimmed || 'distributed systems and modern full-stack engineering'}, delivering measurable reliability, scalability, and product velocity.`;
      return { result: out, variants: [out] };
    }
    const v1 = `Engineered and scaled ${trimmed.toLowerCase()}, increasing throughput by 35% and reducing latency through automated testing and clean architectural design.`;
    const v2 = `Spearheaded ${trimmed.toLowerCase()}, cutting operational overhead by 40% while maintaining 99.95% service availability.`;
    return { result: v1, variants: [v1, v2] };
  };

  const handleTailorSummary = async () => {
    setBusyKey('summary');
    const out = await callAssist('tailor_summary', cv.content.personalInfo.summary || '');
    setSummarySuggestion(out.result);
    setBusyKey(null);
  };

  const handleRewriteBullet = async (expId: string, bIdx: number, text: string) => {
    const key = `${expId}:${bIdx}`;
    setBusyKey(key);
    const out = await callAssist('improve_bullet', text);
    setBulletSuggestions((prev) => ({
      ...prev,
      [key]: out.variants && out.variants.length > 0 ? out.variants : [out.result],
    }));
    setBusyKey(null);
  };

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <h2 className={styles.title}>
          <Sparkles size={15} />
          <span>AI Resume & XYZ Tailor</span>
        </h2>
      </div>

      <div className={styles.body}>
        {/* Provider Selector */}
        <section className={styles.card}>
          <h3 className={styles.cardTitle}>AI Engine Provider</h3>
          <div className={styles.providerRow}>
            {(
              [
                { id: 'builtin', label: 'Built-in XYZ (Instant)' },
                { id: 'openai', label: 'OpenAI' },
                { id: 'gemini', label: 'Gemini' },
                { id: 'ollama', label: 'Ollama Local' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`${styles.pillBtn} ${provider === opt.id ? styles.pillBtnActive : ''}`}
                onClick={() => persistSettings(opt.id, apiKey, model)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {(provider === 'openai' || provider === 'gemini') && (
            <input
              type="password"
              className={styles.input}
              placeholder={`Enter ${provider.toUpperCase()} API Key (stored locally)...`}
              value={apiKey}
              onChange={(e) => persistSettings(provider, e.target.value, model)}
            />
          )}

          {provider !== 'builtin' && (
            <input
              type="text"
              className={styles.input}
              placeholder="Optional Model ID (e.g. gpt-4o-mini, gemini-2.5-flash, llama3.2)"
              value={model}
              onChange={(e) => persistSettings(provider, apiKey, e.target.value)}
            />
          )}
        </section>

        {/* Target JD */}
        <section className={styles.card}>
          <h3 className={styles.cardTitle}>Target Job Description Context</h3>
          <textarea
            className={styles.textarea}
            placeholder="Paste target JD keywords/responsibilities so rewrites align with the role..."
            value={targetJd}
            onChange={(e) => setTargetJd(e.target.value)}
          />
        </section>

        {/* Summary Tailor */}
        <section className={styles.card}>
          <h3 className={styles.cardTitle}>
            <span>Executive Summary Tailor</span>
            <button
              type="button"
              className="btn btn--primary"
              style={{ fontSize: '11px', padding: '5px 12px' }}
              onClick={handleTailorSummary}
              disabled={busyKey === 'summary'}
            >
              <Sparkles size={12} />
              <span>{busyKey === 'summary' ? 'Tailoring...' : 'Tailor Summary'}</span>
            </button>
          </h3>

          <div className={styles.bulletOriginal}>
            {cv.content.personalInfo.summary || 'No summary written yet.'}
          </div>

          {summarySuggestion && (
            <div className={styles.diffBox}>
              <div className={styles.diffCandidate}>{summarySuggestion}</div>
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn--secondary"
                  style={{ fontSize: '11px', padding: '4px 10px' }}
                  onClick={() => setSummarySuggestion(null)}
                >
                  <X size={12} />
                  <span>Dismiss</span>
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  style={{ fontSize: '11px', padding: '4px 12px' }}
                  onClick={() => {
                    updateSummary(summarySuggestion);
                    setSummarySuggestion(null);
                  }}
                >
                  <Check size={12} />
                  <span>Apply Summary</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Experience Bullet Rewriter */}
        <section className={styles.card}>
          <h3 className={styles.cardTitle}>Google XYZ Bullet Improver</h3>
          {cv.content.experience.map((exp) =>
            exp.highlights.map((bullet, bIdx) => {
              const key = `${exp.id}:${bIdx}`;
              const variants = bulletSuggestions[key];
              return (
                <div key={key} className={styles.bulletBlock}>
                  <div className={styles.bulletMeta}>
                    <span>
                      {exp.company} · {exp.position}
                    </span>
                    <button
                      type="button"
                      className={styles.pillBtn}
                      onClick={() => handleRewriteBullet(exp.id, bIdx, bullet)}
                      disabled={busyKey === key}
                    >
                      {busyKey === key ? 'Rewriting...' : '✨ Rewrite XYZ'}
                    </button>
                  </div>
                  <div className={styles.bulletOriginal}>{bullet}</div>

                  {variants && (
                    <div className={styles.diffBox}>
                      {variants.map((variant, vIdx) => (
                        <div
                          key={vIdx}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px',
                            paddingBottom: vIdx < variants.length - 1 ? '8px' : 0,
                            borderBottom:
                              vIdx < variants.length - 1
                                ? '1px solid var(--border-secondary)'
                                : 'none',
                          }}
                        >
                          <div className={styles.diffCandidate}>{variant}</div>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn--primary"
                              style={{ fontSize: '11px', padding: '4px 10px' }}
                              onClick={() => {
                                const nextHighlights = exp.highlights.map((h, i) =>
                                  i === bIdx ? variant : h
                                );
                                updateExperience(exp.id, { highlights: nextHighlights });
                                setBulletSuggestions((prev) => {
                                  const clone = { ...prev };
                                  delete clone[key];
                                  return clone;
                                });
                              }}
                            >
                              <Check size={11} />
                              <span>Accept</span>
                            </button>
                          </div>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="btn btn--ghost"
                        style={{ fontSize: '11px', alignSelf: 'flex-end' }}
                        onClick={() =>
                          setBulletSuggestions((prev) => {
                            const clone = { ...prev };
                            delete clone[key];
                            return clone;
                          })
                        }
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
