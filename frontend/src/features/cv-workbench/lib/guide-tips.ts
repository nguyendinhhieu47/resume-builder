/**
 * @file guide-tips.ts
 * @description Which of the mascot's tips (`workbench.guide.tips`) belongs to what is open.
 */

import type { IndustryPresetId } from '@/contracts/cv.contract';

import { editorView, type EditorSelection, type EditorView } from './editor-selection.ts';
import type { BuilderViewMode } from './workbench-url-state';

export type SectionTip = Exclude<EditorView, 'overview'>;
export type ModeTip = 'templates' | 'design' | 'check';
export type TipId = 'overview' | SectionTip | ModeTip;

/** `null` where the mascot is not there. */
export function tipFor(mode: BuilderViewMode, selection: EditorSelection | null): TipId | null {
  switch (mode) {
    case 'split':
      return editorView(selection);
    case 'ats':
      return 'check';
    case 'templates':
    case 'design':
      return mode;
    default:
      return null;
  }
}

export function hasThirdRule(id: SectionTip): id is 'experience' | 'projects' {
  return id === 'experience' || id === 'projects';
}

/** The general preset only repeats the rule about the summary. */
export function industryForTip(industry: IndustryPresetId | undefined): IndustryPresetId | null {
  return industry && industry !== 'general' ? industry : null;
}
