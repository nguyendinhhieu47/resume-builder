'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Undo2,
  X,
} from 'lucide-react';
import type { AiProposedChange } from '@/contracts/ai.contract';
import { formatDiffPreview } from '../../lib/ai-proposal-applier';
import styles from './ai-proposal-card.module.css';

export interface AiProposalCardProps {
  proposal: AiProposedChange;
  canUndo: boolean;
  onApply: () => void;
  onReject: () => void;
  onUndo: () => void;
}

export function AiProposalCard({
  proposal,
  canUndo,
  onApply,
  onReject,
  onUndo,
}: AiProposalCardProps) {
  const t = useTranslations('workbench.ai');
  const [expanded, setExpanded] = useState(
    proposal.kind === 'patch_content' || proposal.kind === 'update_design'
  );

  const { beforeText, afterText } = useMemo(
    () => formatDiffPreview(proposal.before, proposal.after),
    [proposal.before, proposal.after]
  );

  const kindLabel = useMemo(() => {
    switch (proposal.kind) {
      case 'patch_content':
        return t('kindContent');
      case 'update_design':
        return t('kindDesign');
      case 'create_cover_letter':
        return t('kindCoverLetter');
      case 'create_application':
        return t('kindTracker');
    }
  }, [proposal.kind, t]);

  const status = proposal.status ?? 'pending';
  const hasDiff = Boolean(beforeText || afterText);

  return (
    <div
      className={`${styles.card} ${status === 'applied' ? styles.cardApplied : ''} ${status === 'rejected' ? styles.cardRejected : ''}`}
    >
      <div className={styles.headerRow}>
        <div className={styles.metaLeft}>
          <span className={styles.kindBadge}>{kindLabel}</span>
          {proposal.section ? (
            <span className={styles.sectionTag}>{proposal.section}</span>
          ) : null}
        </div>
      </div>

      <p className={styles.summary}>{proposal.summary}</p>

      {hasDiff ? (
        <>
          <button
            type="button"
            className={styles.diffToggle}
            onClick={() => setExpanded((e) => !e)}
          >
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            <span>{expanded ? t('hideDiff') : t('showDiff')}</span>
          </button>

          {expanded ? (
            <div className={styles.diffBox}>
              {beforeText ? <pre className={styles.diffBefore}>{beforeText}</pre> : null}
              {afterText ? <pre className={styles.diffAfter}>{afterText}</pre> : null}
            </div>
          ) : null}
        </>
      ) : null}

      <div className={styles.actionsRow}>
        {status === 'pending' ? (
          <div className={styles.btnGroup}>
            <button type="button" className={styles.applyBtn} onClick={onApply}>
              <Check size={12} />
              <span>{t('applyChange')}</span>
            </button>
            <button type="button" className={styles.rejectBtn} onClick={onReject}>
              <X size={12} />
              <span>{t('rejectChange')}</span>
            </button>
          </div>
        ) : status === 'applied' ? (
          <>
            <span className={styles.statusApplied}>
              <Check size={12} />
              <span>{t('appliedLabel')}</span>
            </span>
            <div className={styles.btnGroup}>
              {proposal.kind === 'create_cover_letter' && proposal.createdResourceId ? (
                <Link
                  href={`/cover-letter-builder?id=${encodeURIComponent(proposal.createdResourceId)}`}
                  className={styles.linkBtn}
                >
                  <span>{t('openCoverLetter')}</span>
                  <ExternalLink size={11} />
                </Link>
              ) : null}
              {proposal.kind === 'create_application' ? (
                <Link href="/job-tracker" className={styles.linkBtn}>
                  <span>{t('openTracker')}</span>
                  <ExternalLink size={11} />
                </Link>
              ) : null}
              {(proposal.kind === 'patch_content' || proposal.kind === 'update_design') &&
              canUndo ? (
                <button type="button" className={styles.undoBtn} onClick={onUndo}>
                  <Undo2 size={11} />
                  <span>{t('undoChange')}</span>
                </button>
              ) : null}
            </div>
          </>
        ) : (
          <span className={styles.statusRejected}>{t('rejectedLabel')}</span>
        )}
      </div>
    </div>
  );
}
