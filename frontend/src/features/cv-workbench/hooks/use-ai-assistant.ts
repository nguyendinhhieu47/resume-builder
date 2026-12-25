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

import { contentForAi } from '../lib/ai-content';
import { chatQuestion } from '../lib/chat-request';
import { chatSession, emptyChatState, followChatId, keepChats, subscribeChats } from '../lib/chat-session';
import { useAiProposals } from './use-ai-proposals';
import { useAuthorCheck } from './use-author-check';
import type { UseCvBuilderReturn } from './use-cv-builder';

export type AiAssistant = ReturnType<typeof useAiAssistant>;

/** What the AI gets to see of the CV: not the photo, which it cannot read and which is large, nor a hidden end date. */
function questionContext(builder: UseCvBuilderReturn) {
  const { cv, documentId, targetJd, aiFocusContext, renderedPageCount } = builder;
  return {
    documentId: documentId || cv.id,
    content: { ...contentForAi(cv.content), personalInfo: { ...cv.content.personalInfo, avatar: undefined } },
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
  const { getOwner } = builder;

  const openChat = useCallback(() => chatSession(docKey, getOwner()), [docKey, getOwner]);
  const getChat = useCallback(() => openChat().getState(), [openChat]);
  const chat = useSyncExternalStore(subscribeChats, getChat, emptyChatState);
  const base = useAiChoice();
  const choice = useMemo<AiChoice>(
    () => ({
      ...base,
      change(change) {
        base.change(change);
        // Another AI has not refused anything.
        if ('provider' in change) openChat().update({ refusal: null });
      },
    }),
    [base, openChat],
  );
  const proposals = useAiProposals(builder, openChat);
  const checkIsAuthorHere = useAuthorCheck(getOwner);

  // Read when a question is sent, which can be before the next render.
  const latest = useRef({ builder, locale });
  useEffect(() => {
    latest.current = { builder, locale };
  });

  const openKey = useRef(docKey);
  useEffect(() => {
    if (openKey.current !== docKey) followChatId(openKey.current, docKey, getOwner());
    openKey.current = docKey;
    openChat().refresh();
  }, [docKey, getOwner, openChat]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') keepChats();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', keepChats);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', keepChats);
      keepChats();
    };
  }, []);

  const setDraft = useCallback((draft: string) => openChat().update({ draft }), [openChat]);
  const addAttachments = useCallback(
    (added: AiChatAttachment[]) => {
      const session = openChat();
      session.update({ attachments: [...session.getState().attachments, ...added] });
    },
    [openChat],
  );
  const removeAttachment = useCallback(
    (id: string) => {
      const session = openChat();
      session.update({ attachments: session.getState().attachments.filter((file) => file.id !== id) });
    },
    [openChat],
  );

  const forgetLostFiles = useCallback(() => openChat().update({ lostFiles: [] }), [openChat]);

  /** Resolves to false when it was not sent. */
  const sendMessage = useCallback(
    (text: string, attachments: AiChatAttachment[] = []) => {
      if (!checkIsAuthorHere()) return Promise.resolve(false);
      const owner = getOwner();
      const { builder: open, locale: language } = latest.current;
      const context = { ...questionContext(open), locale: language };
      return openChat().ask(chatQuestion({ text, attachments, context, owner }));
    },
    [checkIsAuthorHere, getOwner, openChat],
  );

  const sendDraft = useCallback(() => {
    const session = openChat();
    const { draft, attachments, lostFiles, isRunning } = session.getState();
    if (isRunning || (!draft.trim() && attachments.length === 0)) return;
    session.update({ draft: '', attachments: [] });
    void sendMessage(draft, attachments).then((isSent) => {
      if (!isSent) session.update({ draft, attachments, lostFiles });
    });
  }, [openChat, sendMessage]);

  const stopGenerating = useCallback(() => openChat().stop(), [openChat]);

  const clearHistory = useCallback(() => {
    const restore = openChat().clear();
    snackbars.add({
      text: t('workbench.ai.cleared'),
      actionLabel: t('workbench.ai.undoChange'),
      onAction: restore,
      closeLabel: t('common.workspace.close'),
    });
  }, [openChat, t]);

  // A question handed over by "Ask AI" on the page or "Fix with AI" in the check.
  const { pendingAiPrompt, clearPendingAiPrompt } = builder;
  useEffect(() => {
    if (!pendingAiPrompt) return;
    const raf = requestAnimationFrame(() => {
      clearPendingAiPrompt();
      const { draft, isRunning } = openChat().getState();
      const canSend = !isRunning && getOwner().access() === 'open';
      if (pendingAiPrompt.autoSend && canSend) void sendMessage(pendingAiPrompt.text);
      else setDraft(draft.trim() ? `${draft.trimEnd()}\n${pendingAiPrompt.text}` : pendingAiPrompt.text);
    });
    return () => cancelAnimationFrame(raf);
  }, [clearPendingAiPrompt, getOwner, openChat, pendingAiPrompt, sendMessage, setDraft]);

  return {
    chat,
    choice,
    setDraft,
    addAttachments,
    removeAttachment,
    forgetLostFiles,
    sendMessage,
    sendDraft,
    stopGenerating,
    clearHistory,
    ...proposals,
  };
}
