/**
 * @file use-ai-assistant.ts
 * @description Connects the AI panel to the chat of the open CV. The chat itself lives in
 * `lib/chat-session.ts`, so a reply goes on while the panel is closed.
 */

'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';
import type { AiChatAttachment } from '@/contracts/ai.contract';

import { requestSettings } from '../lib/ai-settings';
import {
  defaultAiSettings,
  getAiSettings,
  subscribeAiSettings,
  updateAiSettings,
} from '../lib/ai-settings-store';
import { openChatReply } from '../lib/chat-request';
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
  const { getOwner } = builder;

  const openChat = useCallback(() => chatSession(docKey, getOwner()), [docKey, getOwner]);
  const getChat = useCallback(() => openChat().getState(), [openChat]);
  const chat = useSyncExternalStore(subscribeChats, getChat, emptyChatState);
  const settings = useSyncExternalStore(subscribeAiSettings, getAiSettings, defaultAiSettings);
  const proposals = useAiProposals(builder, openChat);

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

  /** Resolves to false when it was not sent; `ask` says why. */
  const sendMessage = useCallback(
    (text: string, attachments: AiChatAttachment[] = []) => {
      const owner = getOwner();
      const access = owner.access();
      if (access !== 'open') {
        const why = access === 'discarded' ? 'common.workspace.guestWorkDeleted' : 'workbench.ai.notice.session';
        snackbars.add({ text: t(why), closeLabel: t('common.workspace.close') });
      }
      const { builder: open, locale: language } = latest.current;
      const choice = requestSettings(getAiSettings());
      const context = questionContext(open);
      return openChat().ask({
        text,
        attachments,
        provider: choice.provider,
        openReply: ({ history, signal }) =>
          openChatReply({ ...context, ...choice, locale: language, messages: history, attachments }, signal, owner),
      });
    },
    [getOwner, openChat, t],
  );

  const sendDraft = useCallback(() => {
    const session = openChat();
    const { draft, attachments, isRunning } = session.getState();
    if (isRunning || (!draft.trim() && attachments.length === 0)) return;
    session.update({ draft: '', attachments: [] });
    void sendMessage(draft, attachments).then((isSent) => {
      if (!isSent) session.update({ draft, attachments });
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
    settings,
    updateSettings: updateAiSettings,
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
