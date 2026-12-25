'use client';

import { useState } from 'react';
import { Eye, Palette, PencilLine, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { EditorShell, type EditorMode } from '@/components/editor-shell';
import { TrashedBanner } from '@/components/trashed-document';
import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { useIsCompactLayout } from '@/lib/use-media-query';

import type { CoverLetterEditor } from '../hooks/use-cover-letter';
import { useJobPost } from '../hooks/use-job-post';
import { readActiveCv, useLetterActions } from '../hooks/use-letter-actions';
import { useLetterExports } from '../hooks/use-letter-exports';
import { withContent, withDesign } from '../lib/letter-content';
import type { UnsentLetter } from '../lib/letter-unsent';
import { LetterAiPanel } from './letter-ai-panel';
import { LetterDesignPanel } from './letter-design-panel';
import { LetterDraftNote } from './letter-draft-note';
import { LetterForm } from './letter-form';
import { LetterPreview } from './letter-preview';
import { LetterTopBar } from './letter-top-bar';
import { LetterUnsentNote } from './letter-unsent-note';

type PanelMode = 'write' | 'ai' | 'design';
type Mode = PanelMode | 'preview';

interface LetterEditorProps {
  letter: CoverLetterDetail;
  /** Another text of this letter that only this device has. */
  unsent: UnsentLetter | null;
  /** It went to the trash while it was open. */
  isTrashed: boolean;
  editor: CoverLetterEditor;
  backHref: string;
}

/** One open letter: the shared editor frame with the letter's panels and its PDF. */
export function LetterEditor({ letter, unsent, isTrashed, editor, backHref }: LetterEditorProps) {
  const t = useTranslations('workspace.coverLetter');
  const { change } = editor;
  const actions = useLetterActions(editor);
  const exports = useLetterExports(editor);
  const isCompact = useIsCompactLayout();
  const [panelMode, setPanelMode] = useState<PanelMode>('write');
  const [isPreviewChosen, setPreviewChosen] = useState(false);
  const [jobDescription, setJobDescription] = useJobPost(editor.current);
  // Mounted in the browser only, once the letter has been read.
  const [cvTitle] = useState(() => readActiveCv()?.title);

  const changeMode = (mode: Mode) => {
    setPreviewChosen(mode === 'preview');
    if (mode !== 'preview') setPanelMode(mode);
    // The panel says it itself.
    if (mode === 'ai') actions.seeFailure?.();
  };

  // Wide screens show the letter beside the panel, so only narrow ones have a mode for it.
  const isPreview = isCompact && isPreviewChosen;
  const modes: EditorMode<Mode>[] = [
    { id: 'write', label: t('modeWrite'), icon: <PencilLine /> },
    { id: 'ai', label: t('modeAi'), icon: <Sparkles /> },
    { id: 'design', label: t('modeDesign'), icon: <Palette /> },
  ];
  if (isCompact) modes.push({ id: 'preview', label: t('modePreview'), icon: <Eye /> });
  const back = { href: backHref, label: t('backDashboard') };

  return (
    <EditorShell
      modes={modes}
      activeMode={isPreview ? 'preview' : panelMode}
      onModeChange={changeMode}
      modesLabel={t('mobileNavAria')}
      back={back}
      view={isPreview ? 'preview' : 'both'}
      splitStorageKey="ezcv_letter_split_ratio"
      defaultSplitRatio={37}
      splitterLabel={t('splitter')}
      topBar={
        <LetterTopBar
          title={letter.title}
          onTitleChange={(title) => change((now) => ({ ...now, title }))}
          saveState={editor.saveState}
          onSolveSave={editor.solveSave}
          exports={exports}
          onSyncFromCv={actions.syncFromCv}
          back={back}
          isCompact={isCompact}
        />
      }
      banner={
        <>
          {isTrashed ? (
            <TrashedBanner
              kind="letter"
              documentId={letter.id}
              getOwner={() => editor.current()?.owner}
              onRestored={() => editor.showTrashed(false)}
            />
          ) : null}
          {unsent ? <LetterUnsentNote onOpen={() => editor.openUnsent(unsent)} /> : null}
          <LetterDraftNote actions={actions} onSeeWhy={() => changeMode('ai')} />
        </>
      }
      panel={
        <>
          {/* Stays mounted, so that its open sections are still open on the way back. */}
          <div hidden={panelMode !== 'write'}>
            <LetterForm
              content={letter.content}
              onChange={(update) => change((now) => withContent(now, update(now.content)))}
              actions={actions}
              cvTitle={cvTitle}
            />
          </div>
          {panelMode === 'ai' ? (
            <LetterAiPanel
              jobDescription={jobDescription}
              onJobDescriptionChange={setJobDescription}
              actions={actions}
            />
          ) : null}
          {panelMode === 'design' ? (
            <LetterDesignPanel
              design={letter.designConfig}
              onChange={(patch) => change((now) => ({ ...now, designConfig: withDesign(now.designConfig, patch) }))}
            />
          ) : null}
        </>
      }
      preview={<LetterPreview letter={letter} />}
    />
  );
}
