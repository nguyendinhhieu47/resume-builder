'use client';

import type { ComponentType } from 'react';
import dynamic from 'next/dynamic';

import type { UseCvBuilderReturn } from '../hooks/use-cv-builder';
import type { ToolMode } from './builder-frame';
import { EditorPanel } from './editor/editor-panel';
import { WorkbenchPanelSkeleton } from './workbench-panel-skeleton';
import styles from './work-panel.module.css';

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

/**
 * One panel per mode. `isFullBleed` is for panels from before EditorShell, which bring their own
 * padding and scroll box: drop it when a panel is rebuilt to use the shell's.
 */
const PANELS: Record<ToolMode, { Panel: ComponentType<PanelProps>; isFullBleed?: boolean }> = {
  split: { Panel: EditorPanel, isFullBleed: true },
  templates: { Panel: TemplatePickerPanel, isFullBleed: true },
  design: { Panel: DesignPanel, isFullBleed: true },
  ai: { Panel: AiAssistantPanel, isFullBleed: true },
  ats: { Panel: AtsLiveAnalyzer, isFullBleed: true },
};

/** The builder's work panel for a mode. */
export function WorkPanel({ mode, builder }: { mode: ToolMode; builder: UseCvBuilderReturn }) {
  const { Panel, isFullBleed } = PANELS[mode];
  return isFullBleed ? (
    <div key={mode} className={styles.fullBleed}>
      <Panel builder={builder} />
    </div>
  ) : (
    <Panel key={mode} builder={builder} />
  );
}
