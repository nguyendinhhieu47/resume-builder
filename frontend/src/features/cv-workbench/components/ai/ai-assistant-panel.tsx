'use client';

import React, { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import {
  CheckCheck,
  FileText,
  Layers,
  MessageSquarePlus,
  Minimize2,
  Sparkles,
  Target,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { useAiAssistant } from '../../hooks/use-ai-assistant';
import { AiComposer } from './ai-composer';
import { AiProposalCard } from './ai-proposal-card';
import styles from './ai-assistant-panel.module.css';

interface AiAssistantPanelProps {
  builder: UseCvBuilderReturn;
}

function renderMessageText(text: string, isUser: boolean) {
  return text.split(/(@\w+)/g).map((part, idx) =>
    /^@\w+$/.test(part) ? (
      <span
        key={idx}
        className={isUser ? styles.mentionTokenUser : styles.mentionTokenAssistant}
      >
        {part}
      </span>
    ) : (
      part
    )
  );
}

export function AiAssistantPanel({ builder }: AiAssistantPanelProps) {
  const t = useTranslations('workbench.ai');
  const threadRef = useRef<HTMLDivElement>(null);

  const {
    settings,
    updateSettings,
    messages,
    draftText,
    setDraftText,
    sending,
    liveStatus,
    activeTool,
    sendMessage,
    stopGenerating,
    clearHistory,
    applyProposal,
    rejectProposal,
    applyAllProposals,
  } = useAiAssistant(builder);

  useEffect(() => {
    const el = threadRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, sending]);

  const quickChips = [
    {
      id: 'tailor',
      icon: <Target size={13} />,
      label: t('chipTailorJd'),
      prompt: t('promptTailorJd'),
    },
    {
      id: 'xyz',
      icon: <Sparkles size={13} />,
      label: t('chipXyzBullets'),
      prompt: t('promptXyzBullets'),
    },
    {
      id: 'one-page',
      icon: <Minimize2 size={13} />,
      label: t('chipOnePage'),
      prompt: t('promptOnePage'),
    },
    {
      id: 'interview',
      icon: <MessageSquarePlus size={13} />,
      label: t('chipMockInterview'),
      prompt: t('promptMockInterview'),
    },
    {
      id: 'cover-tracker',
      icon: <FileText size={13} />,
      label: t('chipCoverTracker'),
      prompt: t('promptCoverTracker'),
    },
  ];

  const hasTargetJd = builder.targetJd.trim().length > 0;
  const pageCount = builder.renderedPageCount || 1;
  const statusText = sending
    ? activeTool
      ? t('runningTool', { tool: activeTool })
      : liveStatus || t('statusThinking')
    : t('statusOnline');

  return (
    <div className={styles.panel}>
      {/* Top Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.emblem} aria-hidden>
            <span className={styles.emblemRing} />
          </span>
          <h2 className={styles.title}>{t('title')}</h2>
        </div>

        <div className={styles.headerRight}>
          <span className={styles.statusPill}>
            <span
              className={`${styles.statusDot} ${sending ? styles.statusDotThinking : ''}`}
            />
            <span>{statusText}</span>
          </span>

          <button
            type="button"
            className={styles.clearBtn}
            onClick={clearHistory}
            disabled={messages.length === 0 && !sending}
            title={t('clearChat')}
            aria-label={t('clearChat')}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </header>

      {/* Context Strip */}
      <div className={styles.contextStrip}>
        <button
          type="button"
          className={`${styles.contextChipBtn} ${hasTargetJd ? styles.contextChipActive : ''}`}
          onClick={() => builder.setViewMode('ats')}
        >
          <Target size={11} />
          <span>{hasTargetJd ? t('jdAttached') : t('attachJdPrompt')}</span>
        </button>

        <button
          type="button"
          className={styles.contextChipBtn}
          onClick={() => void sendMessage(t('promptOnePage'))}
        >
          <Layers size={11} />
          <span>{t('pageCountBadge', { count: pageCount })}</span>
        </button>
      </div>

      {/* Scrollable Conversation Thread */}
      <div
        ref={threadRef}
        role="log"
        aria-live="polite"
        aria-label={t('threadAria')}
        className={styles.thread}
      >
        {messages.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyHero}>
              <h3 className={styles.emptyTitle}>{t('emptyTitle')}</h3>
              <p className={styles.emptySubtitle}>{t('emptySubtitle')}</p>
            </div>
            <div className={styles.chipsGrid}>
              {quickChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className={styles.quickChip}
                  onClick={() => void sendMessage(chip.prompt)}
                >
                  {chip.icon}
                  <span>{chip.label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const isLast = idx === messages.length - 1;
            const pendingCount = (msg.proposals ?? []).filter(
              (p) => !p.status || p.status === 'pending'
            ).length;

            return (
              <div
                key={msg.id}
                className={`${styles.msgCol} ${isUser ? styles.msgUser : styles.msgAssistant}`}
              >
                {msg.attachments && msg.attachments.length > 0 ? (
                  <div className={styles.attachPreviewRow}>
                    {msg.attachments.map((att) => (
                      <span key={att.id} className={styles.attachBadge}>
                        <FileText size={11} />
                        <span>{att.name}</span>
                      </span>
                    ))}
                  </div>
                ) : null}

                {!isUser && msg.toolSteps && msg.toolSteps.length > 0 ? (
                  <div className={styles.toolStepsRow}>
                    {msg.toolSteps.map((tool) => (
                      <span key={tool} className={styles.toolStepBadge}>
                        <Wrench size={10} />
                        <span>{tool}</span>
                      </span>
                    ))}
                  </div>
                ) : null}

                {msg.text ? (
                  <p
                    className={`${styles.bubble} ${isUser ? styles.bubbleUser : styles.bubbleAssistant} ${msg.stopped ? styles.bubbleStopped : ''}`}
                  >
                    {renderMessageText(msg.text, isUser)}
                  </p>
                ) : !isUser && sending && isLast ? (
                  <span className={styles.typingBubble} aria-label={t('statusThinking')}>
                    <span className={styles.typingDot} />
                    <span className={styles.typingDot} />
                    <span className={styles.typingDot} />
                  </span>
                ) : null}

                {!isUser && msg.proposals && msg.proposals.length > 0 ? (
                  <div className={styles.proposalsStack}>
                    {pendingCount >= 2 ? (
                      <div className={styles.applyAllRow}>
                        <button
                          type="button"
                          className={styles.applyAllBtn}
                          onClick={() => void applyAllProposals(msg.id)}
                        >
                          <CheckCheck size={12} />
                          <span>{t('applyAll', { count: pendingCount })}</span>
                        </button>
                      </div>
                    ) : null}

                    {msg.proposals.map((prop) => (
                      <AiProposalCard
                        key={prop.id}
                        proposal={prop}
                        canUndo={builder.canUndo}
                        onApply={() => void applyProposal(msg.id, prop.id)}
                        onReject={() => rejectProposal(msg.id, prop.id)}
                        onUndo={builder.undo}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      {/* Anchored ChatComposer */}
      <div className={styles.composerDock}>
        <AiComposer
          text={draftText}
          onTextChange={setDraftText}
          sending={sending}
          settings={settings}
          onUpdateSettings={updateSettings}
          focusContext={builder.aiFocusContext}
          onClearFocusContext={() => builder.setAiFocusContext(null)}
          onSend={(text, attachments) => void sendMessage(text, attachments)}
          onStop={stopGenerating}
        />
      </div>
    </div>
  );
}
