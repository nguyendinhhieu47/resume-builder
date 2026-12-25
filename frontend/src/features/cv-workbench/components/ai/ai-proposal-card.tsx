'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, CircleSlash, FileText, Info, KanbanSquare, Mail, Palette, TriangleAlert, Undo2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { LinkButton } from '@/components/link-button';

import type { ChatProposal, ProposalView } from '../../lib/ai-proposal';
import styles from './ai-proposal-card.module.css';
import { ProposalChanges } from './proposal-changes';

const KINDS = {
  patch_content: { label: 'kindContent', Icon: FileText },
  update_design: { label: 'kindDesign', Icon: Palette },
  create_cover_letter: { label: 'kindCoverLetter', Icon: Mail },
  create_application: { label: 'kindTracker', Icon: KanbanSquare },
} as const;

export interface AiProposalCardProps {
  proposal: ChatProposal;
  /** What it does to the CV as it is now. */
  view: ProposalView;
  isApplying: boolean;
  /** An application takes the open job post along. */
  hasJobPost: boolean;
  onApply: () => void;
  onReject: () => void;
  onUndo: () => void;
}

/** One change the AI proposes. Nothing happens before "Apply". */
export function AiProposalCard({ proposal, view, isApplying, hasJobPost, onApply, onReject, onUndo }: AiProposalCardProps) {
  const t = useTranslations('workbench.ai');
  const changesId = useId();
  const leftId = useId();
  const cardRef = useRef<HTMLElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const { state, canUndo, changes, originals, reworked, isCovered } = view;
  const left = [
    { note: 'originalsLeft', groups: originals },
    { note: 'reworkedLeft', groups: reworked },
  ] as const;
  const [isOpenByHand, setOpenByHand] = useState<boolean | null>(null);
  const isOpen = isOpenByHand ?? state === 'pending';
  const { label, Icon } = KINDS[proposal.kind];
  const { createdResourceId } = proposal;

  // The pressed button is replaced by the next one; the keyboard goes along. A person who has
  // moved on in the meantime stays where they are.
  const wasPressed = useRef(false);
  useEffect(() => {
    if (!wasPressed.current) return;
    wasPressed.current = false;
    const { activeElement } = document;
    if (activeElement !== document.body && !cardRef.current?.contains(activeElement)) return;
    (actionsRef.current?.querySelector<HTMLElement>('button, a') ?? cardRef.current)?.focus();
  }, [state]);

  const act = (action: () => void) => () => {
    wasPressed.current = true;
    setOpenByHand(null);
    action();
  };

  return (
    <article ref={cardRef} tabIndex={-1} aria-label={proposal.summary} className={styles.card}>
      <div className={styles.top}>
        <span className={styles.kind}>
          <Icon aria-hidden="true" />
          {t(label)}
        </span>
        {state === 'applied' ? (
          <Badge status="success">
            <Check aria-hidden="true" className={styles.badgeIcon} />
            {t('appliedLabel')}
          </Badge>
        ) : null}
        {state === 'rejected' ? (
          <Badge status="neutral">
            <CircleSlash aria-hidden="true" className={styles.badgeIcon} />
            {t('rejectedLabel')}
          </Badge>
        ) : null}
      </div>

      <p className={styles.summary}>{proposal.summary}</p>

      {(state === 'nothing' && originals.length + reworked.length === 0) || state === 'invalid' ? (
        <p className={styles.note}>
          <Info aria-hidden="true" />
          {t(state === 'nothing' ? 'nothingToApply' : 'cannotApply')}
        </p>
      ) : null}

      {(proposal.hasExamples || proposal.isModelText) && (state === 'pending' || state === 'applied') ? (
        <p className={styles.note}>
          <TriangleAlert aria-hidden="true" />
          {t(proposal.hasExamples ? 'hasExamples' : 'isModelText')}
        </p>
      ) : null}

      {isCovered ? (
        <p className={styles.note}>
          <Info aria-hidden="true" />
          {t('coveredByLater')}
        </p>
      ) : null}

      {changes.length > 0 ? (
        <>
          <Button
            variant="text"
            size="s"
            icon={<ChevronDown className={isOpen ? styles.open : undefined} />}
            aria-expanded={isOpen}
            aria-controls={isOpen ? changesId : undefined}
            className={styles.toggle}
            onPress={() => setOpenByHand(!isOpen)}
          >
            {t(isOpen ? 'hideDiff' : 'showDiff')}
          </Button>
          {isOpen ? <ProposalChanges id={changesId} changes={changes} /> : null}
          {proposal.kind === 'create_application' && state === 'pending' && hasJobPost ? (
            <p className={styles.note}>
              <Info aria-hidden="true" />
              {t('jobPostAttached')}
            </p>
          ) : null}
        </>
      ) : null}

      {left.map(({ note, groups }) => (groups.length > 0 ? (
        <div key={note} className={styles.left}>
          <p className={styles.note}>
            <Info aria-hidden="true" />
            {t(note)}
          </p>
          <ProposalChanges id={`${leftId}-${note}`} changes={groups} />
        </div>
      ) : null))}

      <div ref={actionsRef} className={styles.actions}>
        {state === 'pending' ? (
          <Button size="s" icon={<Check />} isLoading={isApplying} onPress={act(onApply)}>
            {t('applyChange')}
          </Button>
        ) : null}
        {state === 'pending' || state === 'nothing' || state === 'invalid' ? (
          <Button variant="tonal" size="s" isDisabled={isApplying} onPress={act(onReject)}>
            {t('rejectChange')}
          </Button>
        ) : null}
        {state === 'applied' && createdResourceId && proposal.kind === 'create_cover_letter' ? (
          <LinkButton size="s" variant="tonal" icon={<Mail />} href={`/cover-letter-builder?id=${encodeURIComponent(createdResourceId)}`}>
            {t('openCoverLetter')}
          </LinkButton>
        ) : null}
        {state === 'applied' && proposal.kind === 'create_application' ? (
          <LinkButton size="s" variant="tonal" icon={<KanbanSquare />} href="/applications">
            {t('openTracker')}
          </LinkButton>
        ) : null}
        {canUndo || state === 'rejected' ? (
          <Button variant="outlined" size="s" icon={<Undo2 />} onPress={act(onUndo)}>
            {t('undoChange')}
          </Button>
        ) : null}
      </div>
    </article>
  );
}
