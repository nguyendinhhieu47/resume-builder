'use client';

import { useMemo, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { Badge } from '@/components/badge';
import type { StatusRole } from '@/lib/status-role';
import { lintText } from '@/lib/writing-rules/lint';
import type { LintField, WritingFinding, WritingSeverity } from '@/lib/writing-rules/types';

import styles from './writing-hints.module.css';

const STATUS: Record<WritingSeverity, StatusRole> = { warning: 'warning', info: 'neutral', todo: 'info' };

/** One line for each kind of finding, with all its phrases. */
function byCode(findings: WritingFinding[]): WritingFinding[][] {
  const groups = new Map<string, WritingFinding[]>();
  for (const finding of findings) groups.set(finding.code, [...(groups.get(finding.code) ?? []), finding]);
  return [...groups.values()];
}

function WritingHints({ findings }: { findings: WritingFinding[] }) {
  const t = useTranslations('workbench.writingLint');
  const tCheck = useTranslations('workbench.check');

  return (
    <span className={styles.hints}>
      {byCode(findings).map((group) => {
        const [{ code, severity, phrase }] = group;
        return (
          <span key={code} className={styles.hint}>
            <Badge status={STATUS[severity]} className={styles.badge}>
              {code === 'tooLong'
                ? t('tooLong.label', { count: Number(phrase) })
                : `${t(`${code}.label`)}: ${group.map((finding) => tCheck('quote', { text: finding.phrase })).join(', ')}`}
            </Badge>
            <span>{t(`${code}.fix`)}</span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * What the shared writing rules say about a text, for below its field; null without anything to
 * say. Only hints: nothing here stops typing, saving or a download.
 */
export function useWritingHints(text: string, field: LintField): ReactNode {
  return useMemo(() => {
    const findings = lintText(text, field);
    return findings.length > 0 ? <WritingHints findings={findings} /> : null;
  }, [text, field]);
}
