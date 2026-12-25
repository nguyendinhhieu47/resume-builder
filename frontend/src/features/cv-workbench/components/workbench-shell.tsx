'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, LayoutTemplate, Palette, PencilLine, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { EditorShell, type EditorMode } from '@/components/editor-shell';
import { Fab } from '@/components/fab';
import type { CvDetail } from '@/contracts/cv.contract';
import { subscribeAuthBroadcast } from '@/lib/auth/client-session';
import { clearAllWorkspaceClientData } from '@/lib/workspace-store';

import { useCvBuilder, type WorkbenchUrlParams } from '../hooks/use-cv-builder';
import { toolModeAfter, type ToolMode } from './builder-frame';
import { BuilderToolbar } from './builder-toolbar';
import { A4CanvasPreview } from './canvas/a4-canvas-preview';
import { ConflictBanner } from './conflict-banner';
import { useJdClearCleanup } from './analyzer/use-jd-clear';
import { useRemovalMessageCleanup } from './editor/use-entry-removal';
import { WorkPanel } from './work-panel';

export interface WorkbenchShellProps {
  cv?: CvDetail;
  /** Document already fetched by the server page; spares the hook a duplicate GET. */
  initialDocument?: CvDetail;
  documentId?: string;
  initialUrlParams?: WorkbenchUrlParams;
}

/** Somebody signed in or out in another tab. */
function useSessionCleanup() {
  const router = useRouter();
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
}

/** Ctrl/Cmd+Z undoes; Ctrl/Cmd+Y or Shift+Z redoes. A text field keeps its own undo. */
function useUndoShortcuts(undo: () => void, redo: () => void) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (!event.ctrlKey && !event.metaKey) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if (key === 'y' || key === 'z') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);
}

/** One open CV: the shared editor frame with the builder's panels and the live page. */
export function WorkbenchShell({ cv, initialDocument, documentId, initialUrlParams }: WorkbenchShellProps) {
  const t = useTranslations('workbench.toolbar');
  const tNav = useTranslations('workbench.mobileNav');
  const builder = useCvBuilder(cv, documentId, initialUrlParams, initialDocument);
  const { viewMode, setViewMode, undo, redo, pendingRemoteUpdate } = builder;

  useSessionCleanup();
  useUndoShortcuts(undo, redo);
  useRemovalMessageCleanup(builder.cv);
  useJdClearCleanup(builder.targetJd);

  // Stays mounted under the full preview, which closes back to it.
  const [lastTool, setLastTool] = useState<ToolMode>('split');
  const tool = toolModeAfter(viewMode, lastTool);
  if (tool !== lastTool) setLastTool(tool);
  const isPreview = viewMode === 'preview';

  const modes: EditorMode<ToolMode>[] = [
    { id: 'split', label: tNav('edit'), icon: <PencilLine /> },
    { id: 'templates', label: t('templates'), shortLabel: tNav('templates'), icon: <LayoutTemplate /> },
    { id: 'design', label: tNav('design'), icon: <Palette /> },
    { id: 'ai', label: t('aiTailor'), shortLabel: tNav('ai'), icon: <Sparkles /> },
    { id: 'ats', label: tNav('check'), icon: <ShieldCheck /> },
  ];
  const back = { href: '/dashboard', label: t('backTitle') };

  return (
    <EditorShell
      modes={modes}
      activeMode={tool}
      onModeChange={setViewMode}
      modesLabel={tNav('aria')}
      back={back}
      view={isPreview ? 'preview' : 'both'}
      splitStorageKey="ezcv_workbench_split_ratio"
      defaultSplitRatio={37}
      splitterLabel={t('splitter')}
      topBar={<BuilderToolbar builder={builder} back={back} />}
      banner={
        pendingRemoteUpdate ? (
          <ConflictBanner
            clientName={pendingRemoteUpdate.clientName}
            onUseOther={builder.acceptRemoteUpdate}
            onKeepMine={builder.dismissRemoteUpdate}
          />
        ) : null
      }
      panel={<WorkPanel mode={tool} builder={builder} />}
      preview={<A4CanvasPreview builder={builder} />}
      // The AI chat has its composer where the button would be.
      mobileFab={
        isPreview || tool !== 'ai' ? (
          <Fab
            variant="filled"
            icon={isPreview ? <X /> : <Eye />}
            label={tNav(isPreview ? 'closePreview' : 'preview')}
            onPress={() => setViewMode(isPreview ? tool : 'preview')}
          />
        ) : null
      }
    />
  );
}
