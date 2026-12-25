'use client';

import { useState, type ComponentType } from 'react';
import dynamic from 'next/dynamic';

import type { UseCvBuilderReturn } from '../hooks/use-cv-builder';
import type { ToolMode } from './builder-frame';
import { EditorPanel } from './editor/editor-panel';
import { WorkbenchPanelSkeleton } from './workbench-panel-skeleton';

interface PanelProps {
  builder: UseCvBuilderReturn;
}

const loading = () => <WorkbenchPanelSkeleton />;

const TemplatePickerPanel = dynamic(
  () => import('./templates/template-picker-panel').then((m) => m.TemplatePickerPanel),
  { loading },
);
const DesignPanel = dynamic(() => import('./design/design-panel').then((m) => m.DesignPanel), { loading });
const AiAssistantPanel = dynamic(() => import('./ai/ai-assistant-panel').then((m) => m.AiAssistantPanel), {
  loading,
});
const AtsLiveAnalyzer = dynamic(() => import('./analyzer/ats-live-analyzer').then((m) => m.AtsLiveAnalyzer), {
  loading,
});

const PANELS: Record<Exclude<ToolMode, 'ai' | 'ats'>, ComponentType<PanelProps>> = {
  split: EditorPanel,
  templates: TemplatePickerPanel,
  design: DesignPanel,
};

/** The builder's work panel for a mode. */
export function WorkPanel({ mode, builder }: { mode: ToolMode; builder: UseCvBuilderReturn }) {
  // The Check panel opens on the job description, not on the list of problems.
  const [startsWithJd, setStartsWithJd] = useState(false);
  const [lastMode, setLastMode] = useState(mode);
  if (mode !== lastMode) {
    setLastMode(mode);
    // Once: from the bar the Check panel opens on its problems again.
    if (mode !== 'ats') setStartsWithJd(false);
  }

  const attachJd = () => {
    setStartsWithJd(true);
    builder.setViewMode('ats');
  };

  if (mode === 'ai') return <AiAssistantPanel builder={builder} onAttachJd={attachJd} />;
  if (mode === 'ats') return <AtsLiveAnalyzer builder={builder} startsWithJd={startsWithJd} />;
  const Panel = PANELS[mode];
  return <Panel key={mode} builder={builder} />;
}
