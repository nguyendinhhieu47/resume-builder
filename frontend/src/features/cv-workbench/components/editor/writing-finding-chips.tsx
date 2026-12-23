/**
 * @file writing-finding-chips.tsx
 * @description Live wording hints (shared CV writing rules) shown under an editor field.
 * Hints only: nothing here blocks typing, saving or export.
 */

'use client';

import React, { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { lintText } from '@/lib/writing-rules/lint';
import type { LintField, WritingFinding } from '@/lib/writing-rules/types';

interface WritingFindingChipsProps {
  text: string;
  field: LintField;
}

function chipColor(finding: WritingFinding): string {
  return finding.severity === 'warning' ? 'var(--p-status-gap)' : 'var(--text-tertiary)';
}

export function WritingFindingChips({ text, field }: WritingFindingChipsProps) {
  const t = useTranslations('workbench.writingLint');
  const findings = useMemo(() => lintText(text, field), [text, field]);

  if (findings.length === 0) return null;

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '6px',
        fontSize: '10px',
        fontFamily: 'var(--p-font-mono)',
        paddingLeft: '24px',
      }}
    >
      {findings.map((finding) => (
        <span
          key={`${finding.code}:${finding.phrase}`}
          title={t(`${finding.code}.fix`)}
          style={{ color: chipColor(finding), display: 'inline-flex', alignItems: 'center', gap: '3px' }}
        >
          {finding.code === 'tooLong'
            ? t('tooLong.label', { count: Number(finding.phrase) })
            : `${t(`${finding.code}.label`)}: “${finding.phrase}”`}
        </span>
      ))}
    </div>
  );
}
