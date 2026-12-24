'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';
import type { CvDetail } from '@/contracts/cv.contract';
import { ApiError } from '@/lib/api-client';
import { createJobApplication, createWorkspaceDocument } from '@/lib/workspace-store';

import {
  applicationOf,
  changesCv,
  cvAfterProposal,
  letterOf,
  undoProposal,
  type ChatProposal,
} from '../lib/ai-proposal';
import { chatSession } from '../lib/chat-session';
import { applyInChat, undoInChat, viewInChat } from '../lib/proposal-history';
import type { UseCvBuilderReturn } from './use-cv-builder';

/** Carries out, takes back and skips what the AI proposes. */
export function useAiProposals(builder: UseCvBuilderReturn, docKey: string) {
  const t = useTranslations();
  const { applyAiCvUpdater, documentId, targetJd } = builder;
  // "Apply all" goes on before React has shown the change before.
  const cvRef = useRef<CvDetail>(builder.cv);
  useEffect(() => {
    cvRef.current = builder.cv;
  }, [builder.cv]);

  const find = useCallback(
    (messageId: string, proposalId: string) =>
      chatSession(docKey).getState().messages.find((m) => m.id === messageId)?.proposals?.find((p) => p.id === proposalId),
    [docKey],
  );

  /** Creates the letter or the application; resolves to its id, or null when it cannot be made. */
  const create = useCallback(
    async (proposal: ChatProposal): Promise<string | null> => {
      const letter = letterOf(proposal);
      if (letter) {
        const created = await createWorkspaceDocument({
          docType: 'cover_letter',
          title: letter.title || t('workbench.ai.kindCoverLetter'),
          templateId: letter.templateId,
          linkedResumeId: documentId ?? null,
          content: letter.content,
        });
        return created.id;
      }
      const application = applicationOf(proposal);
      if (!application) return null;
      const { company, position, status, jobUrl, notes } = application;
      const created = await createJobApplication({
        resumeId: documentId ?? null,
        coverLetterId: null,
        company,
        position,
        status,
        jobUrl: jobUrl || null,
        jobDescription: targetJd || null,
        salaryRange: null,
        notes: notes || null,
        appliedAt: status === 'applied' ? new Date().toISOString() : null,
        followUpAt: null,
      });
      return created.id;
    },
    [documentId, t, targetJd],
  );

  const applyProposal = useCallback(
    async (messageId: string, proposalId: string) => {
      const session = chatSession(docKey);
      const proposal = find(messageId, proposalId);
      const { messages } = session.getState();
      if (!proposal || viewInChat(messages, messageId, proposalId, cvRef.current).state !== 'pending') return;

      if (changesCv(proposal)) {
        const applied = applyInChat(messages, messageId, proposalId, cvRef.current);
        if (!applied) return;
        cvRef.current = applied.cv;
        applyAiCvUpdater((cv) => cvAfterProposal(cv, proposal) ?? cv);
        session.edit(() => applied.messages);
        return;
      }

      // One press, one document: also when the button is pressed twice or the panel opened again.
      const key = `${messageId}/${proposalId}`;
      if (session.getState().applying.includes(key)) return;
      session.update({ applying: [...session.getState().applying, key] });
      let createdId: string | null = null;
      let isFull = false;
      try {
        createdId = await create(proposal);
      } catch (error) {
        isFull = error instanceof ApiError && error.code === 'GUEST_QUOTA_EXCEEDED';
      }
      session.update({ applying: session.getState().applying.filter((k) => k !== key) });
      if (createdId) {
        session.setProposal(messageId, proposalId, { status: 'applied', createdResourceId: createdId });
        return;
      }
      // The proposal stays pending, and "Apply all" goes on with the next one.
      snackbars.add({
        text: t(isFull ? 'workbench.ai.applyQuota' : 'workbench.ai.applyFailed', { summary: proposal.summary }),
        closeLabel: t('common.workspace.close'),
      });
    },
    [applyAiCvUpdater, create, docKey, find, t],
  );

  const applyAllProposals = useCallback(
    async (messageId: string) => {
      const message = chatSession(docKey).getState().messages.find((m) => m.id === messageId);
      for (const { id } of message?.proposals ?? []) await applyProposal(messageId, id);
    },
    [applyProposal, docKey],
  );

  const rejectProposal = useCallback(
    (messageId: string, proposalId: string) =>
      chatSession(docKey).setProposal(messageId, proposalId, { status: 'rejected' }),
    [docKey],
  );

  /** Takes back an applied change, or a "skip". */
  const undoProposalById = useCallback(
    (messageId: string, proposalId: string) => {
      const session = chatSession(docKey);
      const undone = undoInChat(session.getState().messages, messageId, proposalId, cvRef.current);
      if (!undone) return;
      const { cv, record, overwritten, isPartial } = undone;
      if (record) {
        cvRef.current = cv;
        applyAiCvUpdater((current) => undoProposal(current, record).cv);
      }
      session.edit(() => undone.messages);
      const notes = [overwritten && t('workbench.ai.undoOverwrote'), isPartial && t('workbench.ai.undoPartly')].filter(Boolean);
      if (notes.length > 0) {
        snackbars.add({ text: notes.join(' '), closeLabel: t('common.workspace.close'), timeoutMs: 10000 });
      }
    },
    [applyAiCvUpdater, docKey, t],
  );

  return { applyProposal, applyAllProposals, rejectProposal, undoProposal: undoProposalById };
}
