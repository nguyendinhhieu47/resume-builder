'use client';

import { useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Target } from 'lucide-react';

import { Button } from '@/components/button';
import { SegmentedButton } from '@/components/segmented-button';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { checkIssues } from '../../lib/check-issues';
import { jdMatch } from '../../lib/jd-keywords';
import { asWrittenInJd } from '../../lib/term-match';
import { AiReviewCard } from './ai-review-card';
import styles from './ats-live-analyzer.module.css';
import { IssueList } from './issue-list';
import { JdMatch } from './jd-match';
import { JdMatcherForm } from './jd-matcher-form';
import { MetricGrid } from './metric-grid';
import { NoteCard } from './note-card';
import { ScoreCard } from './score-card';
import { useAiReview } from './use-ai-review';
import { useKeywordAdd } from './use-keyword-add';

type View = 'issues' | 'jd';

/** The Check panel: the CV's score, what to fix, and how it compares with a job description. */
export function AtsLiveAnalyzer({ builder, startsWithJd }: { builder: UseCvBuilderReturn; startsWithJd: boolean }) {
  const t = useTranslations('workbench.check');
  const { targetJd } = builder;
  // The evaluator compares in lower case; people read `PostgreSQL`.
  const atsResult = useMemo(() => {
    const written = (terms: string[]) => terms.map((term) => asWrittenInJd(targetJd, term));
    const { matchedKeywords, missingKeywords } = builder.atsResult;
    return {
      ...builder.atsResult,
      matchedKeywords: written(matchedKeywords),
      missingKeywords: written(missingKeywords),
    };
  }, [builder.atsResult, targetJd]);
  const panelRef = useRef<HTMLElement>(null);
  const [view, setView] = useState<View>(startsWithJd ? 'jd' : 'issues');
  const keywordAdd = useKeywordAdd(builder, atsResult.missingKeywords, panelRef);
  const { choice, entry, run } = useAiReview(builder);

  const match = jdMatch(targetJd, atsResult);
  const aiIssues = entry?.review?.mode === 'hybrid' ? entry.review.issues : [];
  const issues = checkIssues(atsResult);
  const count = issues.length + aiIssues.length;

  return (
    <section ref={panelRef} tabIndex={-1} className={styles.panel} aria-label={t('title')}>
      <ScoreCard score={atsResult.score} issueCount={count} hasJd={match.state === 'matched'} />
      <SegmentedButton
        aria-label={t('viewsLabel')}
        items={[
          { id: 'issues', label: t('viewIssues'), count },
          { id: 'jd', label: t('viewJd'), icon: <Target /> },
        ]}
        selectedKeys={[view]}
        onSelectionChange={([next]) => setView(next)}
      />
      {view === 'issues' ? (
        <>
          <IssueList
            builder={builder}
            issues={issues}
            aiIssues={aiIssues}
            choice={choice}
            groupName={keywordAdd.groupName}
            onAddKeyword={keywordAdd.add}
            onSeeKeywords={() => setView('jd')}
          />
          <MetricGrid breakdown={atsResult.breakdown} />
          {match.state === 'empty' ? (
            <NoteCard icon={<Target />} title={t('viewJd')}>
              <p>{t('jdEmptyHint')}</p>
              <Button variant="tonal" onPress={() => setView('jd')}>
                {t('jdAdd')}
              </Button>
            </NoteCard>
          ) : null}
          <AiReviewCard builder={builder} choice={choice} entry={entry} onRun={run} />
        </>
      ) : (
        <>
          <JdMatcherForm targetJd={targetJd} setTargetJd={builder.setTargetJd} />
          <JdMatch match={match} groupName={keywordAdd.groupName} onAddKeyword={keywordAdd.add} />
        </>
      )}
    </section>
  );
}
