'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, LayoutTemplate, Palette, PencilLine, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { EditorShell, type EditorMode } from '@/components/editor-shell';
import { Fab } from '@/components/fab';
import { TrashedBanner, TrashedNotice } from '@/components/trashed-document';
import type { CvDetail } from '@/contracts/cv.contract';
import { subscribeAuthBroadcast } from '@/lib/auth/client-session';
import { clearWorkspaceFor, type StoredDocumentRecord } from '@/lib/workspace-store';

import { useCvBuilder, type UseCvBuilderReturn, type WorkbenchUrlParams } from '../hooks/use-cv-builder';
import { useGuide } from '../hooks/use-guide';
import { toolModeAfter, type ToolMode } from './builder-frame';
import { BuilderMissing } from './builder-missing';
import { BuilderToolbar } from './builder-toolbar';
import { A4CanvasPreview } from './canvas/a4-canvas-preview';
import { ConflictBanner } from './conflict-banner';
import { useJdClearCleanup } from './analyzer/use-jd-clear';
import { useRemovalMessageCleanup } from './editor/use-entry-removal';
import { MascotGuide } from './guide/mascot-guide';
import { WorkPanel } from './work-panel';

export interface WorkbenchShellProps {
  cv?: CvDetail;
  /** Document already fetched by the server page; spares the hook a duplicate GET. */
  initialDocument?: StoredDocumentRecord;
  documentId?: string;
  initialUrlParams?: WorkbenchUrlParams;
  /** Shown while the CV is looked for in this browser. */
  loading?: ReactNode;
}

/** Somebody signed in or out in another tab. */
function useSessionCleanup() {
  const router = useRouter();
  useEffect(() => {
    return subscribeAuthBroadcast((kind) => {
      clearWorkspaceFor(kind, { isElsewhere: true });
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

/** The CV of the URL, or why there is none to edit. */
export function WorkbenchShell({ cv, initialDocument, documentId, initialUrlParams, loading }: WorkbenchShellProps) {
  const t = useTranslations('workbench.toolbar');
  const router = useRouter();
  const builder = useCvBuilder(cv, documentId, initialUrlParams, initialDocument);
  const { openProblem, reopen } = builder;
  const problem = openProblem?.kind;

  useSessionCleanup();
  useEffect(() => {
    if (problem === 'letter') router.replace(`/cover-letter-builder?id=${encodeURIComponent(documentId ?? '')}`);
    if (problem !== 'missing') return;
    window.addEventListener('online', reopen);
    return () => window.removeEventListener('online', reopen);
  }, [problem, documentId, reopen, router]);

  if (openProblem?.kind === 'missing') {
    return (
      <BuilderMissing
        documentId={documentId}
        canSignIn={openProblem.canSignIn}
        isRetrying={builder.isReopening}
        onRetry={reopen}
      />
    );
  }
  if (problem === 'trashed' && documentId) {
    return (
      <TrashedNotice
        kind="cv"
        documentId={documentId}
        getOwner={builder.getOwner}
        onRestored={reopen}
        isOpening={builder.isReopening}
        back={{ href: '/dashboard', label: t('backTitle') }}
      />
    );
  }
  // The content on screen is not this CV's, unless the page brought it.
  if (problem === 'letter' || (!builder.isOpen && !initialDocument)) return loading;
  return <OpenBuilder builder={builder} />;
}

/** One open CV: the shared editor frame with the builder's panels and the live page. */
function OpenBuilder({ builder }: { builder: UseCvBuilderReturn }) {
  const t = useTranslations('workbench.toolbar');
  const tNav = useTranslations('workbench.mobileNav');
  const { viewMode, setViewMode, undo, redo, pendingRemoteUpdate } = builder;

  useUndoShortcuts(undo, redo);
  useRemovalMessageCleanup(builder.cv);
  useJdClearCleanup(builder);

  // Stays mounted under the full preview, which closes back to it.
  const [lastTool, setLastTool] = useState<ToolMode>('split');
  const tool = toolModeAfter(viewMode, lastTool);
  if (tool !== lastTool) setLastTool(tool);
  const isPreview = viewMode === 'preview';
  const guide = useGuide(builder, tool);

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
        <>
          {builder.isTrashed && builder.documentId ? (
            <TrashedBanner
              kind="cv"
              documentId={builder.documentId}
              getOwner={builder.getOwner}
              onRestored={() => builder.noteTrash(false)}
            />
          ) : null}
          {pendingRemoteUpdate ? (
            <ConflictBanner
              clientName={pendingRemoteUpdate.clientName}
              onUseOther={builder.acceptRemoteUpdate}
              onKeepMine={builder.dismissRemoteUpdate}
            />
          ) : null}
        </>
      }
      panel={<WorkPanel mode={tool} builder={builder} />}
      panelCorner={guide.isVisible ? <MascotGuide guide={guide} builder={builder} mode={tool} /> : null}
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
