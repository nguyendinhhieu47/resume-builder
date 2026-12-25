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
  proposalView,
  type ChatProposal,
} from '../lib/ai-proposal';
import type { ChatSession } from '../lib/chat-session';
import { applyInChat, findProposal, undoInChat } from '../lib/proposal-history';
import type { UseCvBuilderReturn } from './use-cv-builder';

/** Carries out, takes back and skips what the AI proposes. */
export function useAiProposals(builder: UseCvBuilderReturn, openChat: () => ChatSession) {
  const t = useTranslations();
  const { applyAiCvUpdater, documentId, getOwner, targetJd } = builder;
  // "Apply all" goes on before React has shown the change before.
  const cvRef = useRef<CvDetail>(builder.cv);
  useEffect(() => {
    cvRef.current = builder.cv;
  }, [builder.cv]);

  const find = useCallback(
    (messageId: string, proposalId: string) =>
      findProposal(openChat().getState().messages, messageId, proposalId),
    [openChat],
  );

  /** Creates the letter or the application for whoever has the CV open; resolves to its id, or null when it cannot be made. */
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
        }, getOwner());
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
      }, getOwner());
      return created.id;
    },
    [documentId, getOwner, t, targetJd],
  );

  const applyProposal = useCallback(
    async (messageId: string, proposalId: string) => {
      const session = openChat();
      const proposal = find(messageId, proposalId);
      if (!proposal || proposalView(proposal, cvRef.current).state !== 'pending') return;

      if (changesCv(proposal)) {
        const applied = applyInChat(session.getState().messages, messageId, proposalId, cvRef.current);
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
    [applyAiCvUpdater, create, openChat, find, t],
  );

  const applyAllProposals = useCallback(
    async (messageId: string) => {
      const message = openChat().getState().messages.find((m) => m.id === messageId);
      for (const { id } of message?.proposals ?? []) await applyProposal(messageId, id);
    },
    [applyProposal, openChat],
  );

  const rejectProposal = useCallback(
    (messageId: string, proposalId: string) =>
      openChat().setProposal(messageId, proposalId, { status: 'rejected' }),
    [openChat],
  );

  /** Takes back an applied change, or a "skip". */
  const undoProposalById = useCallback(
    (messageId: string, proposalId: string) => {
      const session = openChat();
      const undone = undoInChat(session.getState().messages, messageId, proposalId, cvRef.current);
      if (!undone) return;
      session.edit(() => undone.messages);
      const cv = undone.takeBack(cvRef.current);
      if (cv === cvRef.current) return; // It was only skipped.
      cvRef.current = cv;
      applyAiCvUpdater(undone.takeBack);
      const { originals, reworked } = undone.view;
      const notes = [originals.length > 0 && t('workbench.ai.undoPartly'), reworked.length > 0 && t('workbench.ai.reworkedLeft')].filter(Boolean);
      if (notes.length > 0) {
        snackbars.add({ text: notes.join(' '), closeLabel: t('common.workspace.close'), timeoutMs: 10000 });
      }
    },
    [applyAiCvUpdater, openChat, t],
  );

  return { applyProposal, applyAllProposals, rejectProposal, undoProposal: undoProposalById };
}
