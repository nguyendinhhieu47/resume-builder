import { useEffect, useRef, type RefObject } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { resolveDocumentLanguage } from '@/i18n/locales';
import { getDocumentPdfLabels } from '@/lib/pdf-engine/pdf-labels';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import {
  addKeyword,
  hasAddedKeyword,
  keywordGroup,
  removeAddedKeyword,
  type AddedKeyword,
} from '../../lib/skill-keyword';
import { useUndoMessage } from './use-undo-message';

/**
 * Adds a missing keyword to the CV as one undo step. The message's undo takes back that keyword and
 * nothing else, also after more typing.
 */
export function useKeywordAdd(
  builder: UseCvBuilderReturn,
  /** The keywords on offer. */
  missing: string[],
  panelRef: RefObject<HTMLElement | null>,
) {
  const t = useTranslations('workbench.check');
  const locale = useLocale();
  const message = useUndoMessage();
  const { cv, applyAiCvUpdater, undoStep } = builder;
  const added = useRef<AddedKeyword | null>(null);
  const pressed = useRef<{ keyword: string; index: number } | null>(null);

  const skills = getDocumentPdfLabels(resolveDocumentLanguage(cv.designConfig?.documentLanguage, locale)).skills;

  // Taken back another way, such as the toolbar's undo: nothing is left for the message to undo.
  useEffect(() => {
    if (!added.current || hasAddedKeyword(cv, added.current)) return;
    added.current = null;
    message.close();
  }, [cv, message]);

  // The pressed chip goes away, and would take the keyboard's place in the page with it.
  useEffect(() => {
    if (!pressed.current || missing.includes(pressed.current.keyword)) return;
    const { index } = pressed.current;
    pressed.current = null;
    const panel = panelRef.current;
    if (!panel || document.activeElement !== document.body) return;
    const chips = panel.querySelectorAll<HTMLElement>('[data-keyword-chip]');
    (chips[Math.min(index, chips.length - 1)] ?? panel).focus();
  }, [missing, panelRef]);

  const add = (keyword: string) => {
    const newGroup = { id: crypto.randomUUID(), name: skills };
    const step = addKeyword(cv, keyword, newGroup);
    if (!step) return;
    pressed.current = { keyword, index: missing.indexOf(keyword) };
    added.current = step.added;
    applyAiCvUpdater((prev) => addKeyword(prev, keyword, newGroup)?.cv ?? prev);
    message.show(t('keywordAdded', { keyword, group: step.added.groupName.trim() || skills }), () =>
      undoStep(cv, (prev) => removeAddedKeyword(prev, step.added)),
    );
  };

  return { add, groupName: keywordGroup(cv)?.name.trim() || skills };
}
