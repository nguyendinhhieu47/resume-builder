/**
 * @file use-ai-assistant.ts
 * @description Connects the AI panel to the chat of the open CV. The chat itself lives in
 * `lib/chat-session.ts`, so a reply goes on while the panel is closed.
 */

'use client';

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';
import type { AiChatAttachment } from '@/contracts/ai.contract';
import { useAiChoice, type AiChoice } from '@/features/ai-credits';

import { chatQuestion } from '../lib/chat-request';
import { chatSession, emptyChatState, followChatId, subscribeChats } from '../lib/chat-session';
import { useAiProposals } from './use-ai-proposals';
import type { UseCvBuilderReturn } from './use-cv-builder';

export type AiAssistant = ReturnType<typeof useAiAssistant>;

/** What the AI gets to see of the CV: not the photo, which it cannot read and which is large. */
function questionContext(builder: UseCvBuilderReturn) {
  const { cv, documentId, targetJd, aiFocusContext, renderedPageCount } = builder;
  return {
    documentId: documentId || cv.id,
    content: { ...cv.content, personalInfo: { ...cv.content.personalInfo, avatar: undefined } },
    designConfig: cv.designConfig ?? {},
    templateId: cv.templateId,
    targetJd,
    focus: aiFocusContext ?? undefined,
    pageMetrics: { pageCount: renderedPageCount || 1, targetPages: 1 },
  };
}

export function useAiAssistant(builder: UseCvBuilderReturn) {
  const locale = useLocale();
  const t = useTranslations();
  const docKey = builder.documentId || builder.cv.id || 'active';

  const getChat = useCallback(() => chatSession(docKey).getState(), [docKey]);
  const chat = useSyncExternalStore(subscribeChats, getChat, emptyChatState);
  const base = useAiChoice();
  const choice = useMemo<AiChoice>(
    () => ({
      ...base,
      change(change) {
        base.change(change);
        // Another AI has not refused anything.
        if ('provider' in change) chatSession(docKey).update({ refusal: null });
      },
    }),
    [base, docKey],
  );
  const proposals = useAiProposals(builder, docKey);

  // Read when a question is sent, which can be before the next render.
  const latest = useRef({ builder, locale });
  useEffect(() => {
    latest.current = { builder, locale };
  });

  const openKey = useRef(docKey);
  useEffect(() => {
    if (openKey.current !== docKey) followChatId(openKey.current, docKey);
    openKey.current = docKey;
    chatSession(docKey).refresh();
  }, [docKey]);

  const setDraft = useCallback((draft: string) => chatSession(docKey).update({ draft }), [docKey]);
  const addAttachments = useCallback(
    (added: AiChatAttachment[]) => {
      const session = chatSession(docKey);
      session.update({ attachments: [...session.getState().attachments, ...added] });
    },
    [docKey],
  );
  const removeAttachment = useCallback(
    (id: string) => {
      const session = chatSession(docKey);
      session.update({ attachments: session.getState().attachments.filter((file) => file.id !== id) });
    },
    [docKey],
  );

  const sendMessage = useCallback(
    (text: string, attachments: AiChatAttachment[] = []) => {
      const { builder: open, locale: language } = latest.current;
      const context = { ...questionContext(open), locale: language };
      return chatSession(docKey).ask(chatQuestion({ text, attachments, context }));
    },
    [docKey],
  );

  const sendDraft = useCallback(() => {
    const session = chatSession(docKey);
    const { draft, attachments, isRunning } = session.getState();
    if (isRunning || (!draft.trim() && attachments.length === 0)) return;
    session.update({ draft: '', attachments: [] });
    void sendMessage(draft, attachments);
  }, [docKey, sendMessage]);

  const stopGenerating = useCallback(() => chatSession(docKey).stop(), [docKey]);

  const clearHistory = useCallback(() => {
    const restore = chatSession(docKey).clear();
    snackbars.add({
      text: t('workbench.ai.cleared'),
      actionLabel: t('workbench.ai.undoChange'),
      onAction: restore,
      closeLabel: t('common.workspace.close'),
    });
  }, [docKey, t]);

  // A question handed over by "Ask AI" on the page or "Fix with AI" in the check.
  const { pendingAiPrompt, clearPendingAiPrompt } = builder;
  useEffect(() => {
    if (!pendingAiPrompt) return;
    const raf = requestAnimationFrame(() => {
      clearPendingAiPrompt();
      const { draft, isRunning } = chatSession(docKey).getState();
      if (pendingAiPrompt.autoSend && !isRunning) void sendMessage(pendingAiPrompt.text);
      else setDraft(draft.trim() ? `${draft.trimEnd()}\n${pendingAiPrompt.text}` : pendingAiPrompt.text);
    });
    return () => cancelAnimationFrame(raf);
  }, [clearPendingAiPrompt, docKey, pendingAiPrompt, sendMessage, setDraft]);

  return {
    chat,
    choice,
    setDraft,
    addAttachments,
    removeAttachment,
    sendMessage,
    sendDraft,
    stopGenerating,
    clearHistory,
    ...proposals,
  };
}
