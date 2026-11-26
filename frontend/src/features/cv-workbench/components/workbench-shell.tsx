/**
 * @file workbench-shell.tsx
 * @description Master interactive workbench container assembling the Reactive Resume Builder,
 * live Harvard ATS preview canvas, and algorithmic scoring engine.
 * Includes draggable split-pane resizing between left and right stages.
 */

'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import type { CvDetail } from '@/contracts/cv.contract';
import { useCvBuilder } from '../hooks/use-cv-builder';
import { BuilderToolbar } from './builder-toolbar';
import { EditorPanel } from './editor/editor-panel';
import { A4CanvasPreview } from './canvas/a4-canvas-preview';
import { AtsLiveAnalyzer } from './analyzer/ats-live-analyzer';
import { TemplatePickerPanel } from './templates/template-picker-panel';
import { DesignPanel } from './design/design-panel';
import { AiAssistantPanel } from './ai/ai-assistant-panel';
import styles from './workbench-shell.module.css';

export interface WorkbenchShellProps {
  cv?: CvDetail;
  documentId?: string;
}

const STORAGE_KEY = 'ezcv_workbench_split_ratio';
const DEFAULT_RATIO = 50;
const MIN_RATIO = 25;
const MAX_RATIO = 75;

export function WorkbenchShell({ cv, documentId }: WorkbenchShellProps) {
  const tWorkbench = useTranslations('workbench');
  const builder = useCvBuilder(cv, documentId);
  const { viewMode, toggleXray, undo, redo } = builder;

  const stageRef = useRef<HTMLDivElement>(null);
  const [splitRatio, setSplitRatio] = useState<number>(DEFAULT_RATIO);
  const [isDragging, setIsDragging] = useState<boolean>(false);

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
        {/* Split View: Editor on Left, Live Harvard Canvas on Right */}
        {viewMode === 'split' && (
          <>
            {/* Left: Editor Panel */}
            <div
              className={styles.paneLeft}
              style={{ width: `${splitRatio}%` }}
            >
              <EditorPanel builder={builder} />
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

            {/* Right: Live A4 Canvas Preview */}
            <div
              className={styles.paneRight}
              style={{ width: `${100 - splitRatio}%` }}
            >
              <A4CanvasPreview builder={builder} />
            </div>
          </>
        )}

        {/* Template Selector View: Template Picker on Left, Live A4 Canvas on Right */}
        {viewMode === 'templates' && (
          <>
            {/* Left: Template Picker Panel */}
            <div
              className={styles.paneLeft}
              style={{ width: `${splitRatio}%` }}
            >
              <TemplatePickerPanel builder={builder} />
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

            {/* Right: Live A4 Canvas Preview */}
            <div
              className={styles.paneRight}
              style={{ width: `${100 - splitRatio}%` }}
            >
              <A4CanvasPreview builder={builder} />
            </div>
          </>
        )}

        {/* Design Customization View: Design Panel on Left, Live A4 Canvas on Right */}
        {viewMode === 'design' && (
          <>
            <div className={styles.paneLeft} style={{ width: `${splitRatio}%` }}>
              <DesignPanel builder={builder} />
            </div>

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

            <div className={styles.paneRight} style={{ width: `${100 - splitRatio}%` }}>
              <A4CanvasPreview builder={builder} />
            </div>
          </>
        )}

        {/* AI Assistant & Google XYZ Tailor View */}
        {viewMode === 'ai' && (
          <>
            <div className={styles.paneLeft} style={{ width: `${splitRatio}%` }}>
              <AiAssistantPanel builder={builder} />
            </div>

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

            <div className={styles.paneRight} style={{ width: `${100 - splitRatio}%` }}>
              <A4CanvasPreview builder={builder} />
            </div>
          </>
        )}

        {/* Fullscreen Preview View */}
        {viewMode === 'preview' && (
          <div className={styles.previewOnlyPane}>
            <A4CanvasPreview builder={builder} />
          </div>
        )}

        {/* ATS Deep Dive View: ATS Score Breakdown & Target JD Matcher on Left, Live A4 Canvas on Right */}
        {viewMode === 'ats' && (
          <>
            {/* Left: ATS Live Analyzer Panel */}
            <div
              className={styles.paneLeft}
              style={{ width: `${splitRatio}%` }}
            >
              <AtsLiveAnalyzer builder={builder} />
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

            {/* Right: Live A4 Canvas Preview */}
            <div
              className={styles.paneRight}
              style={{ width: `${100 - splitRatio}%` }}
            >
              <A4CanvasPreview builder={builder} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
