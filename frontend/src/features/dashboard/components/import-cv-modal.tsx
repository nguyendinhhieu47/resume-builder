'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Dialog, DiscardDialog } from '@/components/dialog';
import { importCvFromFile, type ImportedCvDraft } from '@/lib/cv-import';

import { clipTitle, importErrorKey, isImportTooLarge, prepareImportedDraft, readPastedCv } from '../lib/import-draft';
import { ImportReviewStep } from './import-review-step';
import { ImportSourceStep, type ImportMode } from './import-source-step';

interface ImportCvModalProps {
  onClose: () => void;
  /** Throws an error with a translated message. After a success the editor replaces the page. */
  onConfirmImport: (draft: ImportedCvDraft, title: string) => Promise<void>;
}

/** A file dropped beside the drop zone would otherwise replace the page, and all that is in it. */
function useNoStrayDrop() {
  useEffect(() => {
    const ignore = (event: globalThis.DragEvent) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
    };
    window.addEventListener('dragover', ignore);
    window.addEventListener('drop', ignore);
    return () => {
      window.removeEventListener('dragover', ignore);
      window.removeEventListener('drop', ignore);
    };
  }, []);
}

export function ImportCvModal({ onClose, onConfirmImport }: ImportCvModalProps) {
  const t = useTranslations('workspace.dashboard');
  const formId = useId();
  const [mode, setMode] = useState<ImportMode>('file');
  const [pastedText, setPastedText] = useState('');
  /** What was read, and whether that was the pasted text: the tab may have changed since. */
  const [result, setResult] = useState<{ draft: ImportedCvDraft; isPasted: boolean } | null>(null);
  const draft = result?.draft ?? null;
  const [title, setTitle] = useState('');
  const [keepLeftovers, setKeepLeftovers] = useState(true);
  const [isParsing, setParsing] = useState(false);
  const [isSubmitting, setSubmitting] = useState(false);
  const [isReturning, setReturning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAsking, setAsking] = useState(false);
  /** Only the last file or text picked is shown, however long the earlier ones take. */
  const lastRead = useRef(0);
  useNoStrayDrop();

  const prepared = useMemo(
    () => (draft ? prepareImportedDraft(draft, keepLeftovers) : null),
    [draft, keepLeftovers],
  );
  const isTooLarge = useMemo(() => prepared !== null && isImportTooLarge(prepared), [prepared]);
  const hasContent = Boolean(draft || pastedText || isParsing || isSubmitting);

  const read = async (from: ImportMode, source: () => ImportedCvDraft | Promise<ImportedCvDraft>) => {
    const call = ++lastRead.current;
    setParsing(true);
    setError(null);
    try {
      // Lets the spinner show before a long text holds up the page.
      await new Promise((resolve) => setTimeout(resolve, 50));
      const parsed = await source();
      if (call !== lastRead.current) return;
      setResult({ draft: parsed, isPasted: from === 'paste' });
      setTitle(clipTitle(parsed.title));
      setKeepLeftovers(true);
    } catch (failure) {
      if (call === lastRead.current) setError(t(importErrorKey(failure)));
    } finally {
      if (call === lastRead.current) setParsing(false);
    }
  };

  const changeMode = (next: ImportMode) => {
    setMode(next);
    setError(null);
  };

  const back = () => {
    setMode(result?.isPasted ? 'paste' : 'file');
    setResult(null);
    setError(null);
    setReturning(true);
  };

  const confirm = async () => {
    if (!prepared || !title.trim() || isTooLarge || isSubmitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirmImport(prepared, title.trim());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('importErrorGeneric'));
      setSubmitting(false);
    }
  };

  return (
    <>
      <Dialog
        isOpen
        onOpenChange={(isOpen) => {
          if (isOpen || isSubmitting) return;
          if (hasContent) setAsking(true);
          else onClose();
        }}
        isDismissable={!hasContent}
        isKeyboardDismissDisabled={hasContent}
        isCloseDisabled={isSubmitting}
        closesOnBack
        fullScreenOnMobile
        title={t('modalImportTitle')}
        closeLabel={t('close')}
        actions={
          <>
            <Button variant="text" isDisabled={isSubmitting} onPress={onClose}>
              {t('cancel')}
            </Button>
            {draft ? (
              <Button type="submit" form={formId} isLoading={isSubmitting} isDisabled={!title.trim() || isTooLarge}>
                {t(isSubmitting ? 'importImportingBtn' : 'importConfirmBtn')}
              </Button>
            ) : mode === 'paste' ? (
              <Button
                isLoading={isParsing}
                onPress={() => {
                  if (!pastedText.trim()) setError(t('importErrorEmpty'));
                  else void read('paste', () => readPastedCv(pastedText));
                }}
              >
                {t('importParseBtn')}
              </Button>
            ) : null}
        </>
      }
    >
      {result && draft ? (
        <ImportReviewStep
          formId={formId}
          draft={draft}
          title={title}
          onTitleChange={setTitle}
          keepLeftovers={keepLeftovers}
          onKeepLeftoversChange={setKeepLeftovers}
          error={isTooLarge ? t('importErrorTooLong') : error}
          isSubmitting={isSubmitting}
          isPasted={result.isPasted}
          onBack={back}
          onSubmit={() => void confirm()}
        />
      ) : (
        <ImportSourceStep
          mode={mode}
          onModeChange={changeMode}
          pastedText={pastedText}
          onPastedTextChange={(text) => {
            setPastedText(text);
            setError(null);
          }}
          isParsing={isParsing}
          error={error}
          isReturning={isReturning}
          onFile={(file) => void read('file', () => importCvFromFile(file))}
        />
      )}
    </Dialog>
    <DiscardDialog isOpen={isAsking && !isSubmitting} onKeep={() => setAsking(false)} onDiscard={onClose} />
    </>
  );
}
