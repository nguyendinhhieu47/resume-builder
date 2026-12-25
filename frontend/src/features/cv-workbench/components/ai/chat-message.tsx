'use client';

import { useMemo, useRef } from 'react';
import { CheckCheck, CircleAlert, FileText, Info, OctagonPause, TriangleAlert, Wrench } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { LoadingIndicator } from '@/components/progress';
import type { CvDetail } from '@/contracts/cv.contract';
import { countsCredits } from '@/features/ai-credits';

import type { AiAssistant } from '../../hooks/use-ai-assistant';
import { proposalView } from '../../lib/ai-proposal';
import type { ChatMessage as Message } from '../../lib/chat-history-store';
import { parseMessage, type TextLine } from '../../lib/chat-text';
import { undosIn } from '../../lib/proposal-history';
import { AiProposalCard } from './ai-proposal-card';
import styles from './chat-message.module.css';
import hidden from './visually-hidden.module.css';

const PROVIDER_LABELS = {
  ezcv: 'providerEzcv',
  builtin: 'providerBuiltin',
  openai: 'providerOpenai',
  gemini: 'providerGemini',
  ollama: 'providerOllama',
} as const;

export interface ChatMessageProps {
  message: Message;
  /** The reply is still coming in. */
  isRunning: boolean;
  cv: CvDetail;
  hasJobPost: boolean;
  assistant: AiAssistant;
}

function Line({ line }: { line: TextLine }) {
  return (
    <span className={styles.line} data-kind={line.kind}>
      {line.parts.map(({ kind, text }, index) => {
        if (kind === 'bold') return <strong key={index}>{text}</strong>;
        if (kind === 'code') return <code key={index}>{text}</code>;
        return kind === 'mention' ? <strong key={index}>{text}</strong> : text;
      })}
    </span>
  );
}

function Proposals({ message, cv, hasJobPost, assistant }: Omit<ChatMessageProps, 'isRunning'>) {
  const t = useTranslations('workbench.ai');
  const listRef = useRef<HTMLDivElement>(null);
  const { proposals } = message;
  const { applying, messages } = assistant.chat;
  const undos = undosIn(messages);
  const cards = useMemo(
    () => (proposals ?? []).map((proposal) => ({ proposal, view: proposalView(proposal, cv, undos) })),
    [cv, proposals, undos],
  );
  const pending = cards.filter(({ view }) => view.state === 'pending').length;
  const isBusy = applying.some((key) => key.startsWith(`${message.id}/`));

  const applyAll = async () => {
    await assistant.applyAllProposals(message.id);
    // The button goes away with the last pending proposal; the keyboard stays with the cards.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) listRef.current?.focus();
    });
  };

  return (
    <div ref={listRef} role="group" tabIndex={-1} aria-label={t('proposalsAria')} className={styles.proposals}>
      {cards.map(({ proposal, view }) => (
        <AiProposalCard
          key={proposal.id}
          proposal={proposal}
          view={view}
          isApplying={applying.includes(`${message.id}/${proposal.id}`)}
          hasJobPost={hasJobPost}
          onApply={() => void assistant.applyProposal(message.id, proposal.id)}
          onReject={() => assistant.rejectProposal(message.id, proposal.id)}
          onUndo={() => assistant.undoProposal(message.id, proposal.id)}
        />
      ))}
      {pending >= 2 ? (
        <Button icon={<CheckCheck />} isLoading={isBusy} className={styles.applyAll} onPress={() => void applyAll()}>
          {t('applyAll', { count: pending })}
        </Button>
      ) : null}
    </div>
  );
}

export function ChatMessage({ message, isRunning, cv, hasJobPost, assistant }: ChatMessageProps) {
  const t = useTranslations('workbench.ai');
  const tCredits = useTranslations('credits');
  const { role, text, attachments, toolSteps, proposals, stopped, insteadOf, isModelText, credit, notices } = message;
  // Chats from before notices existed only know that they stopped.
  const notice = message.notice ?? (stopped ? 'stopped' : undefined);
  const lines = useMemo(() => parseMessage(text), [text]);
  const isUser = role === 'user';

  return (
    <li className={styles.message} data-role={role}>
      <span className={hidden.hidden}>{t(isUser ? 'fromYou' : 'fromAi')}</span>

      {attachments?.length ? (
        <ul className={styles.tags}>
          {attachments.map((file) => (
            <li key={file.id} className={styles.tag}>
              <FileText aria-hidden="true" />
              {file.name}
            </li>
          ))}
        </ul>
      ) : null}

      {toolSteps?.length ? (
        <ul aria-label={t('toolStepsAria')} className={styles.tags}>
          {toolSteps.map((tool) => (
            <li key={tool} className={styles.tag}>
              <Wrench aria-hidden="true" />
              {t.has(`tools.${tool}` as never) ? t(`tools.${tool}` as never) : tool}
            </li>
          ))}
        </ul>
      ) : null}

      {text ? (
        <div className={styles.bubble}>
          {lines.map((line, index) => (
            <Line key={index} line={line} />
          ))}
        </div>
      ) : proposals?.length && !isRunning ? (
        <div className={styles.bubble}>{t('proposalsOnly', { count: proposals.length })}</div>
      ) : isRunning ? (
        <LoadingIndicator aria-label={t('statusThinking')} />
      ) : null}

      {notice ? (
        <p className={styles.notice} data-status={notice === 'stopped' ? 'neutral' : 'warning'}>
          {notice === 'stopped' ? <OctagonPause aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
          <span>
            {t(`notice.${notice}`)}
            {credit && countsCredits(assistant.choice.credits) ? ` ${tCredits(`outcome.${credit}`)}` : null}
          </span>
        </p>
      ) : null}
      {notices?.map((code) => (
        <p key={code} className={styles.notice} data-status="neutral">
          <Info aria-hidden="true" />
          {tCredits(code === 'ANSWER_CUT' ? 'notices.answerCut' : 'notices.inputShortened')}
        </p>
      ))}
      {insteadOf ? (
        <p className={styles.notice} data-status="neutral">
          <Info aria-hidden="true" />
          {t('answeredInstead', { provider: t(PROVIDER_LABELS[insteadOf]) })}
        </p>
      ) : null}

      {/* Each proposal says so itself. */}
      {isModelText && !proposals?.length ? (
        <p className={styles.notice} data-status="neutral">
          <TriangleAlert aria-hidden="true" />
          {t('isModelText')}
        </p>
      ) : null}

      {proposals?.length ? (
        <Proposals message={message} cv={cv} hasJobPost={hasJobPost} assistant={assistant} />
      ) : null}
    </li>
  );
}
