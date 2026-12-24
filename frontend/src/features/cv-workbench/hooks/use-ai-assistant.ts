/**
 * @file use-ai-assistant.ts
 * @description Manages AI Assistant chat state, SSE streaming with Go tool-calling,
 * scoped local persistence, and Diff Proposal Apply/Reject execution with Undo support.
 */

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { snackbars } from '@/components/snackbar';
import type {
  AiChatAttachment,
  AiChatEvent,
  AiChatMessage,
  AiProposedChange,
  AiProvider,
} from '@/contracts/ai.contract';
import { CoverLetterContentSchema } from '@/contracts/cover-letter.contract';
import type { DesignConfig } from '@/contracts/cv.contract';
import type { JobStatus } from '@/contracts/job-tracker.contract';
import {
  createJobApplication,
  createWorkspaceDocument,
  readScopedJson,
  WORKSPACE_KEYS,
  writeScopedJson,
} from '@/lib/workspace-store';
import type { UseCvBuilderReturn } from './use-cv-builder';
import { ApiError } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { checkAuthor, createWorkOwner, type WorkOwner } from '@/lib/workspace/work-owner';
import {
  clearByokKeys,
  getByokKey,
  migrateLegacyApiKey,
  setByokKey,
  stripPersistedApiKey,
} from '@/lib/ai/byok-key-store';
import { registerWorkspaceCleanupHook } from '@/lib/workspace/storage';
import {
  applyContentPatchToCv,
  applyDesignPatchToCv,
} from '../lib/ai-proposal-applier';
import { loadChat, saveChat } from '../lib/chat-history-store';
import { createChatTurns } from '../lib/chat-turns';
import { createDeltaBuffer, type DeltaBuffer } from '../lib/delta-buffer';

export interface AiSettingsState {
  provider: AiProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
}

const DEFAULT_SETTINGS: AiSettingsState = {
  provider: 'builtin',
  apiKey: '',
  model: '',
  baseUrl: '',
};

// BYOK keys live in memory only; drop them whenever workspace data is cleared.
registerWorkspaceCleanupHook(clearByokKeys, { whenSessionEnds: true });

let msgSeq = 0;
function nextMsgId(prefix: string): string {
  msgSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${msgSeq}`;
}

export function useAiAssistant(builder: UseCvBuilderReturn) {
  const locale = useLocale();
  const t = useTranslations();
  const docKey = builder.documentId || builder.cv.id || 'active';

  const [settings, setSettings] = useState<AiSettingsState>(DEFAULT_SETTINGS);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<string | null>(null);

  const [turns] = useState(createChatTurns);
  const deltaBufferRef = useRef<DeltaBuffer | null>(null);
  const messagesRef = useRef<AiChatMessage[]>(messages);
  const settingsRef = useRef<AiSettingsState>(settings);
  const hydratedRef = useRef(false);
  // Read when writing: the CV can get another id while an answer is still coming in.
  const docKeyRef = useRef(docKey);
  /** Who opened the CV. */
  const ownerRef = useRef<WorkOwner | null>(null);

  useEffect(() => {
    docKeyRef.current = docKey;
  }, [docKey]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Hydrate persisted AI settings & per-document chat history
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const savedSettings = readScopedJson<Partial<AiSettingsState>>(
        WORKSPACE_KEYS.aiSettings,
        {}
      );
      const { settings: persisted, migrated } = migrateLegacyApiKey(savedSettings);
      if (migrated) writeScopedJson(WORKSPACE_KEYS.aiSettings, persisted);
      const provider = savedSettings.provider ?? 'builtin';
      setSettings({
        provider,
        apiKey: getByokKey(provider),
        model: savedSettings.model ?? '',
        baseUrl: savedSettings.baseUrl ?? '',
      });

      // Same CV, new id: the running chat is not stored yet and is written when it settles.
      if (turns.isRunning()) return;
      ownerRef.current ??= createWorkOwner();
      const docMessages = loadChat(docKey, ownerRef.current.scope());
      messagesRef.current = docMessages;
      setMessages(docMessages);
      hydratedRef.current = true;
    });
    return () => cancelAnimationFrame(raf);
  }, [docKey, turns]);

  /** What is asked and made here is in the name of whoever opened the CV, or not at all. */
  const startAsAuthor = useCallback(async () => {
    const owner = (ownerRef.current ??= createWorkOwner());
    checkAuthor(owner);
    await ensureSession();
    checkAuthor(owner);
  }, []);

  const persistMessages = useCallback((next: AiChatMessage[]) => {
    if (hydratedRef.current) saveChat(docKeyRef.current, next, ownerRef.current?.scope());
  }, []);

  // The ref is the synchronous source of truth, so persisting never happens inside a setState
  // updater. Streaming events pass `persist: false`; sendMessage persists once when it settles.
  const updateMessages = useCallback(
    (updater: (prev: AiChatMessage[]) => AiChatMessage[], persist = true) => {
      const next = updater(messagesRef.current);
      messagesRef.current = next;
      setMessages(next);
      if (persist) persistMessages(next);
    },
    [persistMessages]
  );

  const updateSettings = useCallback((patch: Partial<AiSettingsState>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (patch.apiKey !== undefined) {
        setByokKey(next.provider, patch.apiKey);
      } else if (patch.provider !== undefined) {
        next.apiKey = getByokKey(next.provider);
      }
      writeScopedJson(WORKSPACE_KEYS.aiSettings, stripPersistedApiKey(next));
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    turns.stop();
    setSending(false);
    setLiveStatus(null);
    setActiveTool(null);
    updateMessages(() => []);
  }, [turns, updateMessages]);

  const stopGenerating = useCallback(() => {
    deltaBufferRef.current?.flushNow();
    turns.stop();
    setSending(false);
    setLiveStatus(null);
    setActiveTool(null);
    updateMessages((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      if (last.role === 'assistant') {
        const updated: AiChatMessage = {
          ...last,
          stopped: true,
          text: last.text || 'Response stopped.',
        };
        return [...prev.slice(0, -1), updated];
      }
      return prev;
    });
  }, [turns, updateMessages]);

  const sendMessage = useCallback(
    async (rawText: string, attachments: AiChatAttachment[] = []) => {
      const trimmed = rawText.trim();
      if ((!trimmed && attachments.length === 0) || turns.isRunning()) return;

      const userMsg: AiChatMessage = {
        id: nextMsgId('u'),
        role: 'user',
        text: trimmed,
        attachments: attachments.length > 0 ? attachments : undefined,
        createdAt: new Date().toISOString(),
      };
      const assistantId = nextMsgId('a');
      const assistantPlaceholder: AiChatMessage = {
        id: assistantId,
        role: 'assistant',
        text: '',
        proposals: [],
        toolSteps: [],
        createdAt: new Date().toISOString(),
      };

      const historyForApi = [...messagesRef.current, userMsg].slice(-12).map((m) => ({
        role: m.role,
        content: m.text,
      }));

      updateMessages((prev) => [...prev, userMsg, assistantPlaceholder], false);
      setSending(true);
      setLiveStatus('Thinking...');
      setActiveTool(null);

      const controller = turns.start();
      const currentSettings = settingsRef.current;
      const patchAssistant = (patch: (m: AiChatMessage) => AiChatMessage) =>
        updateMessages((prev) => prev.map((m) => (m.id === assistantId ? patch(m) : m)), false);
      const deltaBuffer = createDeltaBuffer((text) =>
        patchAssistant((m) => ({ ...m, text: m.text + text }))
      );
      deltaBufferRef.current = deltaBuffer;

      try {
        await startAsAuthor();
        const res = await fetch('/api/v1/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            documentId: builder.documentId || builder.cv.id,
            locale,
            messages: historyForApi,
            content: builder.cv.content,
            designConfig: builder.cv.designConfig ?? {},
            templateId: builder.cv.templateId,
            targetJd: builder.targetJd,
            focus: builder.aiFocusContext ?? undefined,
            pageMetrics: {
              pageCount: builder.renderedPageCount || 1,
              targetPages: 1,
            },
            attachments: attachments.map((a) => ({
              id: a.id,
              name: a.name,
              size: a.size,
              content: a.content,
            })),
            provider: currentSettings.provider,
            apiKey: currentSettings.apiKey,
            model: currentSettings.model,
            baseUrl: currentSettings.baseUrl,
          }),
        });

        if (!res.ok || !res.body) {
          let errMsg = `Request failed (${res.status})`;
          try {
            const errBody = (await res.json()) as { message?: string };
            if (errBody?.message) errMsg = errBody.message;
          } catch {
            // Ignore non-JSON error
          }
          throw new Error(errMsg);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const handleEvent = (ev: AiChatEvent) => {
          if (ev.type !== 'delta') deltaBuffer.flushNow();
          switch (ev.type) {
            case 'status':
              if (ev.message) setLiveStatus(ev.message);
              break;
            case 'tool_start':
              if (ev.toolName) {
                setActiveTool(ev.toolName);
                patchAssistant((m) => ({
                  ...m,
                  toolSteps: Array.from(new Set([...(m.toolSteps ?? []), ev.toolName!])),
                }));
              }
              break;
            case 'tool_done':
              setActiveTool(null);
              break;
            case 'delta':
              if (ev.delta) deltaBuffer.push(ev.delta);
              break;
            case 'proposal':
              if (ev.proposal) {
                const prop: AiProposedChange = {
                  ...ev.proposal,
                  status: 'pending',
                };
                patchAssistant((m) => ({ ...m, proposals: [...(m.proposals ?? []), prop] }));
              }
              break;
            case 'error':
              if (ev.error) {
                patchAssistant((m) => ({
                  ...m,
                  text: m.text ? `${m.text}\n\n${ev.error}` : ev.error!,
                  stopped: true,
                }));
              }
              break;
            case 'done':
              setLiveStatus(null);
              setActiveTool(null);
              break;
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let sepIdx = buffer.indexOf('\n\n');
          while (sepIdx !== -1) {
            const rawFrame = buffer.slice(0, sepIdx);
            buffer = buffer.slice(sepIdx + 2);
            for (const line of rawFrame.split('\n')) {
              const trimmedLine = line.trim();
              if (!trimmedLine.startsWith('data:')) continue;
              const jsonText = trimmedLine.slice(5).trim();
              if (!jsonText) continue;
              try {
                const parsed = JSON.parse(jsonText) as AiChatEvent;
                handleEvent(parsed);
              } catch {
                // Ignore malformed SSE frame
              }
            }
            sepIdx = buffer.indexOf('\n\n');
          }
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          const message =
            err instanceof ApiError && err.status === 401
              ? t('workspace.integrations.sessionEnded')
              : err instanceof Error && err.message
                ? err.message
                : 'Unable to reach AI Assistant.';
          deltaBuffer.flushNow();
          patchAssistant((m) => ({ ...m, text: m.text || message, stopped: true }));
        }
      } finally {
        // On abort stopGenerating/clearHistory already settled the message; do not append late text.
        if (!controller.signal.aborted) deltaBuffer.flushNow();
        if (deltaBufferRef.current === deltaBuffer) deltaBufferRef.current = null;
        // A stopped turn was settled and stored when it was stopped; the next one may be running.
        if (turns.finish(controller)) {
          // Persist once per turn, outside any setState updater.
          persistMessages(messagesRef.current);
          setSending(false);
          setLiveStatus(null);
          setActiveTool(null);
        }
      }
    },
    [
      builder.aiFocusContext,
      builder.cv.content,
      builder.cv.designConfig,
      builder.cv.id,
      builder.cv.templateId,
      builder.documentId,
      builder.renderedPageCount,
      builder.targetJd,
      locale,
      persistMessages,
      startAsAuthor,
      t,
      turns,
      updateMessages,
    ]
  );

  // Consume external handoff prompts from Canvas ("Ask AI") or Check Panel ("Fix with AI" / "Auto-fix")
  useEffect(() => {
    const pending = builder.pendingAiPrompt;
    if (!pending) return;

    const raf = requestAnimationFrame(() => {
      builder.clearPendingAiPrompt();
      if (pending.autoSend) {
        void sendMessage(pending.text, []);
      } else {
        setDraftText(pending.text);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [builder, sendMessage]);

  const executeProposal = useCallback(
    async (prop: AiProposedChange): Promise<{ ok: boolean; createdResourceId?: string }> => {
      if (prop.kind === 'create_cover_letter' || prop.kind === 'create_application') await startAsAuthor();
      if (prop.kind === 'patch_content') {
        builder.applyAiCvUpdater((prev) => applyContentPatchToCv(prev, prop.payload));
        return { ok: true };
      }
      if (prop.kind === 'update_design') {
        builder.applyAiCvUpdater((prev) =>
          applyDesignPatchToCv(prev, {
            templateId:
              typeof prop.payload.templateId === 'string' ? prop.payload.templateId : undefined,
            designConfig:
              prop.payload.designConfig && typeof prop.payload.designConfig === 'object'
                ? (prop.payload.designConfig as Partial<DesignConfig>)
                : undefined,
          })
        );
        return { ok: true };
      }
      if (prop.kind === 'create_cover_letter') {
        const parsedContent = CoverLetterContentSchema.safeParse(prop.payload.content ?? {});
        if (!parsedContent.success) return { ok: false };
        const created = await createWorkspaceDocument({
          docType: 'cover_letter',
          title:
            typeof prop.payload.title === 'string' && prop.payload.title.trim()
              ? prop.payload.title.trim()
              : 'Cover Letter',
          templateId:
            typeof prop.payload.templateId === 'string'
              ? prop.payload.templateId
              : 'harvard-ats-clean',
          linkedResumeId: builder.documentId ?? null,
          content: parsedContent.data,
        });
        return { ok: true, createdResourceId: created.id };
      }
      if (prop.kind === 'create_application') {
        const company =
          typeof prop.payload.company === 'string' ? prop.payload.company.trim() : '';
        const position =
          typeof prop.payload.position === 'string' ? prop.payload.position.trim() : '';
        if (!company || !position) return { ok: false };
        const rawStatus =
          typeof prop.payload.status === 'string' ? prop.payload.status : 'saved';
        const status: JobStatus = (
          ['saved', 'applied', 'interviewing', 'offer', 'rejected'].includes(rawStatus)
            ? rawStatus
            : 'saved'
        ) as JobStatus;
        const created = await createJobApplication({
          resumeId: builder.documentId ?? null,
          coverLetterId: null,
          company,
          position,
          status,
          jobUrl: typeof prop.payload.jobUrl === 'string' ? prop.payload.jobUrl : null,
          jobDescription: builder.targetJd || null,
          salaryRange: null,
          notes: typeof prop.payload.notes === 'string' ? prop.payload.notes : null,
          appliedAt: status === 'applied' ? new Date().toISOString() : null,
          followUpAt: null,
        });
        return { ok: true, createdResourceId: created.id };
      }
      return { ok: false };
    },
    [builder, startAsAuthor]
  );

  const applyProposal = useCallback(
    async (messageId: string, proposalId: string) => {
      const msg = messagesRef.current.find((m) => m.id === messageId);
      const target = msg?.proposals?.find((p) => p.id === proposalId);
      if (!target || target.status === 'applied') return;

      let error: unknown;
      const outcome = await executeProposal(target).catch((err: unknown) => {
        error = err;
        return { ok: false, createdResourceId: undefined };
      });
      if (!outcome.ok) {
        // The proposal stays pending, and "Apply all" goes on with the next one.
        const isFull = error instanceof ApiError && error.code === 'GUEST_QUOTA_EXCEEDED';
        snackbars.add({
          text: t(isFull ? 'workbench.ai.applyQuota' : 'workbench.ai.applyFailed', { summary: target.summary }),
          closeLabel: t('common.workspace.close'),
        });
        return;
      }

      updateMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                proposals: (m.proposals ?? []).map((p) =>
                  p.id === proposalId
                    ? {
                        ...p,
                        status: 'applied',
                        createdResourceId: outcome.createdResourceId,
                      }
                    : p
                ),
              }
            : m
        )
      );
    },
    [executeProposal, t, updateMessages]
  );

  const rejectProposal = useCallback(
    (messageId: string, proposalId: string) => {
      updateMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                proposals: (m.proposals ?? []).map((p) =>
                  p.id === proposalId ? { ...p, status: 'rejected' } : p
                ),
              }
            : m
        )
      );
    },
    [updateMessages]
  );

  const applyAllProposals = useCallback(
    async (messageId: string) => {
      const msg = messagesRef.current.find((m) => m.id === messageId);
      const pending = (msg?.proposals ?? []).filter((p) => !p.status || p.status === 'pending');
      for (const prop of pending) {
        await applyProposal(messageId, prop.id);
      }
    },
    [applyProposal]
  );

  return {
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
  };
}
