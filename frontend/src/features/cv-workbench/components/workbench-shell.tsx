/**
 * @file workbench-shell.tsx
 * @description Master interactive workbench container assembling the Reactive Resume Builder,
 * live Harvard ATS preview canvas, and algorithmic scoring engine.
 * Includes draggable split-pane resizing between left and right stages.
 */

'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { CvDetail } from '@/contracts/cv.contract';
import { subscribeAuthBroadcast } from '@/lib/auth/client-session';
import { clearAllWorkspaceClientData } from '@/lib/workspace-store';
import { useCvBuilder, type WorkbenchUrlParams } from '../hooks/use-cv-builder';
import { BuilderToolbar } from './builder-toolbar';
import { EditorPanel } from './editor/editor-panel';
import { A4CanvasPreview } from './canvas/a4-canvas-preview';
import { WorkbenchPanelSkeleton } from './workbench-panel-skeleton';
import { MobileWorkbenchNav } from './mobile-workbench-nav';
import styles from './workbench-shell.module.css';

const AtsLiveAnalyzer = dynamic(
  () => import('./analyzer/ats-live-analyzer').then((m) => m.AtsLiveAnalyzer),
  { loading: () => <WorkbenchPanelSkeleton /> }
);
const TemplatePickerPanel = dynamic(
  () => import('./templates/template-picker-panel').then((m) => m.TemplatePickerPanel),
  { loading: () => <WorkbenchPanelSkeleton /> }
);
const DesignPanel = dynamic(
  () => import('./design/design-panel').then((m) => m.DesignPanel),
  { loading: () => <WorkbenchPanelSkeleton /> }
);
const AiAssistantPanel = dynamic(
  () => import('./ai/ai-assistant-panel').then((m) => m.AiAssistantPanel),
  { loading: () => <WorkbenchPanelSkeleton /> }
);

export interface WorkbenchShellProps {
  cv?: CvDetail;
  /** Document already fetched by the server page; spares the hook a duplicate GET. */
  initialDocument?: CvDetail;
  documentId?: string;
  initialUrlParams?: WorkbenchUrlParams;
}

const STORAGE_KEY = 'ezcv_workbench_split_ratio';
const DEFAULT_RATIO = 50;
const MIN_RATIO = 25;
const MAX_RATIO = 75;

export function WorkbenchShell({
  cv,
  initialDocument,
  documentId,
  initialUrlParams,
}: WorkbenchShellProps) {
  const router = useRouter();
  const tWorkbench = useTranslations('workbench');
  const builder = useCvBuilder(cv, documentId, initialUrlParams, initialDocument);
  const { viewMode, setViewMode, toggleXray, undo, redo } = builder;

  const stageRef = useRef<HTMLDivElement>(null);
  const [splitRatio, setSplitRatio] = useState<number>(DEFAULT_RATIO);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  useEffect(() => {
    return subscribeAuthBroadcast((kind) => {
      clearAllWorkspaceClientData();
      if (kind === 'logout') {
        router.replace('/login');
        router.refresh();
      } else if (kind === 'guest-reset') {
        router.replace('/dashboard');
        router.refresh();
      }
    });
  }, [router]);

  // Load saved split ratio from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = parseFloat(saved);
        if (!isNaN(parsed) && parsed >= MIN_RATIO && parsed <= MAX_RATIO) {
          requestAnimationFrame(() => {
            setSplitRatio(parsed);
          });
        }
      }
    } catch {
      // Ignore localStorage errors (e.g. private mode)
    }
  }, []);

  // Keyboard shortcuts: Alt+X (X-Ray), Ctrl/Cmd+Z (Undo), Ctrl/Cmd+Y or Shift+Z (Redo)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'x' || e.key === 'X')) {
        e.preventDefault();
        toggleXray();
        return;
      }
      const target = e.target as HTMLElement | null;
      const inEditable =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (!inEditable && (e.ctrlKey || e.metaKey)) {
        if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
          e.preventDefault();
          undo();
        } else if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) {
          e.preventDefault();
          redo();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleXray, undo, redo]);

  // Pointer drag logic for vertical splitter
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    setIsDragging(true);

    const onPointerMove = (moveEvt: PointerEvent) => {
      if (!stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      const pointerX = moveEvt.clientX - rect.left;
      const newRatio = (pointerX / rect.width) * 100;
      const clamped = Math.min(Math.max(newRatio, MIN_RATIO), MAX_RATIO);
      setSplitRatio(clamped);
    };

    const onPointerUp = (upEvt: PointerEvent) => {
      setIsDragging(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';

      if (stageRef.current) {
        const rect = stageRef.current.getBoundingClientRect();
        const pointerX = upEvt.clientX - rect.left;
        const newRatio = (pointerX / rect.width) * 100;
        const clamped = Math.min(Math.max(newRatio, MIN_RATIO), MAX_RATIO);
        try {
          localStorage.setItem(STORAGE_KEY, clamped.toFixed(1));
        } catch {
          // Ignore
        }
      }
    };

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }, []);

  // Double click splitter to reset to exactly 50%
  const handleDoubleClick = useCallback(() => {
    setSplitRatio(DEFAULT_RATIO);
    try {
      localStorage.setItem(STORAGE_KEY, String(DEFAULT_RATIO));
    } catch {
      // Ignore
    }
  }, []);

  const isPreviewOnly = viewMode === 'preview';

  return (
    <div className={styles.workbenchRoot}>
      {/* Top Application Toolbar */}
      <BuilderToolbar builder={builder} />

      {builder.pendingRemoteUpdate ? (
        <div className={styles.agentConflictBanner} role="alert">
          <span>
            {tWorkbench('agent.conflictMessage', {
              client: builder.pendingRemoteUpdate.clientName,
            })}
          </span>
          <div className={styles.agentConflictActions}>
            <button
              type="button"
              className={styles.agentConflictBtnPrimary}
              onClick={builder.acceptRemoteUpdate}
            >
              {tWorkbench('agent.applyAgentVersion')}
            </button>
            <button
              type="button"
              className={styles.agentConflictBtnSecondary}
              onClick={builder.dismissRemoteUpdate}
            >
              {tWorkbench('agent.keepMine')}
            </button>
          </div>
        </div>
      ) : null}

      {/* Main Interactive Stage */}
      <div ref={stageRef} className={styles.stage}>
        {!isPreviewOnly && (
          <>
            {/* Left: Active Workspace Panel */}
            <div
              className={styles.paneLeft}
              style={{ width: `${splitRatio}%` }}
            >
              {viewMode === 'split' && <EditorPanel builder={builder} />}
              {viewMode === 'templates' && <TemplatePickerPanel builder={builder} />}
              {viewMode === 'design' && <DesignPanel builder={builder} />}
              {viewMode === 'ai' && <AiAssistantPanel builder={builder} />}
              {viewMode === 'ats' && <AtsLiveAnalyzer builder={builder} />}
            </div>

            {/* Draggable Divider */}
            <div
              className={`${styles.splitter} ${isDragging ? styles.splitterDragging : ''}`}
              onPointerDown={handlePointerDown}
              onDoubleClick={handleDoubleClick}
              title="Drag horizontally to resize panes · Double click to reset to 50%"
            >
              <div className={styles.splitterLine} />
              <div className={styles.splitterPill}>
                <div className={styles.splitterDots}>
                  <div className={styles.splitterDot} />
                  <div className={styles.splitterDot} />
                  <div className={styles.splitterDot} />
                </div>
              </div>
            </div>
          </>
        )}

        {/* Right: Persistent Live A4 Canvas Preview (stays mounted across tab switches) */}
        <div
          className={isPreviewOnly ? styles.previewOnlyPane : styles.paneRight}
          style={isPreviewOnly ? undefined : { width: `${100 - splitRatio}%` }}
        >
          <A4CanvasPreview builder={builder} />
        </div>
      </div>

      {/* Phones and portrait tablets: one pane at a time, tools in a bottom bar. */}
      <MobileWorkbenchNav viewMode={viewMode} onChange={setViewMode} />
    </div>
  );
}
