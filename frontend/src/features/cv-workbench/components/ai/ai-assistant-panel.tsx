'use client';

import type { MouseEvent } from 'react';
import { BriefcaseBusiness, CircleCheck, Eye, LoaderCircle, Minimize2, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Chip } from '@/components/chip';
import { IconButton } from '@/components/icon-button';
import { Tooltip } from '@/components/tooltip';

import { useAiAssistant, type AiAssistant } from '../../hooks/use-ai-assistant';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './ai-assistant-panel.module.css';
import { AiComposer } from './ai-composer';
import { ChatThread } from './chat-thread';

interface AiAssistantPanelProps {
  builder: UseCvBuilderReturn;
}

function PanelHeader({ builder, assistant }: { builder: UseCvBuilderReturn; assistant: AiAssistant }) {
  const t = useTranslations('workbench.ai');
  const tNav = useTranslations('workbench.mobileNav');
  const { isRunning, tool, messages } = assistant.chat;
  const toolName = tool && (t.has(`tools.${tool}` as never) ? t(`tools.${tool}` as never) : tool);

  return (
    <header className={styles.header}>
      <div className={styles.heading}>
        <h2 className={styles.title}>{t('title')}</h2>
        <p className={styles.status}>
          {isRunning ? <LoaderCircle aria-hidden="true" className={styles.spinner} /> : <CircleCheck aria-hidden="true" />}
          {isRunning ? (toolName ? `${toolName}…` : t('statusThinking')) : t('statusOnline')}
        </p>
      </div>
      <IconButton
        aria-label={tNav('preview')}
        className={styles.preview}
        onPress={() => builder.setViewMode('preview')}
      >
        <Eye />
      </IconButton>
      <Tooltip content={t('clearChat')}>
        <IconButton aria-label={t('clearChat')} isDisabled={messages.length === 0} onPress={assistant.clearHistory}>
          <Trash2 />
        </IconButton>
      </Tooltip>
    </header>
  );
}

/** What the AI takes into account besides the CV: the job post and the number of pages. */
function ContextChips({ builder, assistant }: { builder: UseCvBuilderReturn; assistant: AiAssistant }) {
  const t = useTranslations('workbench.ai');
  const hasJobPost = builder.targetJd.trim().length > 0;
  const pages = builder.renderedPageCount;

  return (
    <div className={styles.context}>
      <Chip
        icon={hasJobPost ? <BriefcaseBusiness /> : <Plus />}
        status={hasJobPost ? 'success' : undefined}
        onPress={() => builder.setViewMode('ats')}
      >
        {t(hasJobPost ? 'jdAttached' : 'attachJdPrompt')}
      </Chip>
      {/* One is also what the builder says before it has laid the pages out. */}
      {pages > 1 ? (
        <Chip
          icon={<Minimize2 />}
          isDisabled={assistant.chat.isRunning}
          onPress={() => void assistant.sendMessage(t('promptOnePage'))}
        >
          {t('shortenPages', { count: pages })}
        </Chip>
      ) : null}
    </div>
  );
}

/** Where EditorShell has its bottom bar. */
const HAS_BOTTOM_BAR = '(max-width: 899px)';

/**
 * The question field keeps the focus while a button of the panel is pressed. The shell hides the
 * bottom bar while someone types; bringing it back in the middle of a press would move the button
 * away from under the finger. In the capture phase, because React Aria stops the event.
 */
function keepFieldFocus(event: MouseEvent) {
  if (!(document.activeElement instanceof HTMLTextAreaElement) || !window.matchMedia(HAS_BOTTOM_BAR).matches) return;
  if ((event.target as Element).closest('button, a')) event.preventDefault();
}

/** Chat with an AI that sees the open CV and proposes changes to it. */
export function AiAssistantPanel({ builder }: AiAssistantPanelProps) {
  const assistant = useAiAssistant(builder);

  return (
    <div className={styles.panel} onMouseDownCapture={keepFieldFocus}>
      <PanelHeader builder={builder} assistant={assistant} />
      <ContextChips builder={builder} assistant={assistant} />
      <ChatThread assistant={assistant} cv={builder.cv} hasJobPost={builder.targetJd.trim().length > 0} />
      <AiComposer
        assistant={assistant}
        focusContext={builder.aiFocusContext}
        onClearFocusContext={() => builder.setAiFocusContext(null)}
      />
    </div>
  );
}
