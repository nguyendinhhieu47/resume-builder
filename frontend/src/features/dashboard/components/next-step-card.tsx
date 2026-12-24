'use client';

import { Briefcase, FileText, Gauge, Wrench } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { initials } from '@/components/avatar';
import { Card } from '@/components/card';
import { LinkButton } from '@/components/link-button';
import { Shape } from '@/components/shape';

import { editorHref } from '../lib/document-links';
import type { NextStep } from '../lib/next-step';
import { warmDocument } from '../lib/warm-document';
import styles from './overview-cards.module.css';

interface NextStepCardProps {
  step: Exclude<NextStep, { kind: 'none' }>;
  /** Empty for a guest. */
  name: string;
}

/** The one thing to do next, worked out from the scores of the résumés. */
export function NextStepCard({ step, name }: NextStepCardProps) {
  const t = useTranslations('workspace.dashboard');

  return (
    <Card className={styles.nextStep}>
      {/* The greeting beside it says the name. */}
      <span className={styles.shape} aria-hidden="true">
        <Shape name="flower" size={104} className={styles.flower}>
          {initials(name) || <FileText className={styles.guestIcon} />}
        </Shape>
      </span>
      <div className={styles.text}>
        <p className={styles.kicker}>{name ? t('greetingName', { name }) : t('greetingGuest')}</p>
        <h2 className={styles.headline}>{headline(step, t)}</h2>
      </div>
      <NextStepAction step={step} />
    </Card>
  );
}

function headline(
  step: NextStepCardProps['step'],
  t: ReturnType<typeof useTranslations<'workspace.dashboard'>>,
): string {
  const { ready } = step;
  if (step.kind === 'improve') {
    const { needsWork } = step;
    return ready > 0 ? t('nextImproveReady', { ready, needsWork }) : t('nextImprove', { needsWork });
  }
  if (step.kind === 'score') return ready > 0 ? t('nextScoreReady', { ready }) : t('nextScore');
  return t('nextApply', { ready });
}

function NextStepAction({ step }: Pick<NextStepCardProps, 'step'>) {
  const t = useTranslations('workspace.dashboard');

  if (step.kind === 'apply') {
    return (
      <LinkButton href="/applications" icon={<Briefcase />} className={styles.action}>
        {t('applyAction')}
      </LinkButton>
    );
  }

  const { doc, kind } = step;
  const label = t(kind === 'improve' ? 'improveAction' : 'scoreAction', { title: doc.title });
  return (
    <LinkButton
      href={editorHref(doc, { checkScore: true })}
      icon={kind === 'improve' ? <Wrench /> : <Gauge />}
      className={styles.action}
      title={label}
      onMouseEnter={() => warmDocument(doc)}
      onFocus={() => warmDocument(doc)}
    >
      <span className={styles.actionLabel}>{label}</span>
    </LinkButton>
  );
}
