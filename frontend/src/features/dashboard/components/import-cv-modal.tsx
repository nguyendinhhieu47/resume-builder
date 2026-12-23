'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ClipboardPaste,
  FileCheck2,
  FileUp,
  Loader2,
  X,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LOCALE_META } from '@/i18n/locales';
import {
  CvImportError,
  importCvFromFile,
  parseJsonResume,
  parseResumeText,
  type CvImportErrorCode,
  type ImportedCvDraft,
} from '@/lib/cv-import';
import styles from './import-cv-modal.module.css';

interface ImportCvModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmImport: (draft: ImportedCvDraft, title: string) => Promise<void>;
}

type ImportMode = 'file' | 'paste';

const ERROR_KEY_BY_CODE: Record<CvImportErrorCode, string> = {
  FILE_TOO_LARGE: 'importErrorTooLarge',
  UNSUPPORTED_FORMAT: 'importErrorUnsupported',
  INVALID_JSON: 'importErrorInvalidJson',
  PDF_EMPTY_TEXT: 'importErrorPdfEmpty',
  DOCX_INVALID: 'importErrorDocx',
  EMPTY_TEXT: 'importErrorEmpty',
};

const SOURCE_FORMAT_LABELS: Record<ImportedCvDraft['sourceFormat'], string> = {
  'ezcv-json': 'EzCV JSON',
  'ezcv-pdf': 'EzCV PDF',
  'json-resume': 'JSON Resume',
  pdf: 'PDF',
  docx: 'DOCX',
  markdown: 'Markdown',
  text: 'TXT',
};

export function ImportCvModal({ open, onClose, onConfirmImport }: ImportCvModalProps) {
  const t = useTranslations('workspace.dashboard');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<ImportMode>('file');
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [draft, setDraft] = useState<ImportedCvDraft | null>(null);
  const [title, setTitle] = useState('');
  const [keepLeftovers, setKeepLeftovers] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  const mapImportError = useCallback(
    (err: unknown): string => {
      if (err instanceof CvImportError) {
        return t(ERROR_KEY_BY_CODE[err.code]);
      }
      return t('importErrorGeneric');
    },
    [t]
  );

  const processFile = useCallback(
    async (file: File) => {
      setParsing(true);
      setErrorMessage(null);
      try {
        const parsed = await importCvFromFile(file);
        setDraft(parsed);
        setTitle(parsed.title);
      } catch (err) {
        setDraft(null);
        setErrorMessage(mapImportError(err));
      } finally {
        setParsing(false);
      }
    },
    [mapImportError]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void processFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void processFile(file);
  };

  const handleParsePastedText = () => {
    const trimmed = pastedText.trim();
    if (!trimmed) {
      setErrorMessage(t('importErrorEmpty'));
      return;
    }

    setErrorMessage(null);
    try {
      const parsed = trimmed.startsWith('{')
        ? parseJsonResume(trimmed)
        : parseResumeText(trimmed, { sourceFormat: 'text' });
      setDraft(parsed);
      setTitle(parsed.title);
    } catch (err) {
      setDraft(null);
      setErrorMessage(mapImportError(err));
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !title.trim() || submitting) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const unplaced = draft.review?.notImported ?? [];
      let preparedDraft = draft;
      if (keepLeftovers && unplaced.length > 0 && !draft.warnings.includes('low_structure')) {
        const existingSummary = draft.content.personalInfo.summary?.trim();
        const appended = [existingSummary, unplaced.join('\n')].filter(Boolean).join('\n\n');
        preparedDraft = {
          ...draft,
          content: {
            ...draft.content,
            personalInfo: {
              ...draft.content.personalInfo,
              summary: appended,
            },
          },
        };
      }
      await onConfirmImport(preparedDraft, title.trim());
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t('importErrorGeneric'));
      setSubmitting(false);
    }
  };

  const handleResetDraft = () => {
    setDraft(null);
    setTitle('');
    setKeepLeftovers(true);
    setErrorMessage(null);
  };

  if (!open) return null;

  const formatPreview = (items: string[]) => {
    const clean = items.map((s) => s.trim()).filter(Boolean);
    if (clean.length === 0) return '';
    return clean.slice(0, 3).join(' · ') + (clean.length > 3 ? '…' : '');
  };

  const sectionPreviews = draft
    ? [
        {
          key: 'exp',
          count: draft.content.experience.length,
          label: t('importCountExp', { count: draft.content.experience.length }),
          preview: formatPreview(
            draft.content.experience.map((x) => x.company || x.position)
          ),
        },
        {
          key: 'edu',
          count: draft.content.education.length,
          label: t('importCountEdu', { count: draft.content.education.length }),
          preview: formatPreview(
            draft.content.education.map((x) => x.institution || x.degree)
          ),
        },
        {
          key: 'skills',
          count: draft.content.skills.length,
          label: t('importCountSkills', { count: draft.content.skills.length }),
          preview: formatPreview(draft.content.skills.map((x) => x.name)),
        },
        {
          key: 'projects',
          count: draft.content.projects.length,
          label: t('importCountProjects', { count: draft.content.projects.length }),
          preview: formatPreview(draft.content.projects.map((x) => x.name)),
        },
        {
          key: 'langs',
          count: (draft.content.languages || []).length,
          label: t('importCountLanguages', { count: (draft.content.languages || []).length }),
          preview: formatPreview((draft.content.languages || []).map((x) => x.language)),
        },
        {
          key: 'certs',
          count: (draft.content.certifications || []).length,
          label: t('importCountCerts', { count: (draft.content.certifications || []).length }),
          preview: formatPreview((draft.content.certifications || []).map((x) => x.title)),
        },
        {
          key: 'awards',
          count: (draft.content.awards || []).length,
          label: t('importCountAwards', { count: (draft.content.awards || []).length }),
          preview: formatPreview((draft.content.awards || []).map((x) => x.title)),
        },
      ].filter((item) => item.count > 0)
    : [];

  return (
    <div
      className={styles.modalBackdrop}
      onClick={() => {
        if (!submitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-cv-modal-title"
    >
      <form
        className={styles.modalCard}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void handleConfirm(e)}
      >
        <div className={styles.modalHeader}>
          <h3 id="import-cv-modal-title" className={styles.modalTitle}>
            {t('modalImportTitle')}
          </h3>
          <button
            type="button"
            className={styles.closeIconBtn}
            onClick={onClose}
            disabled={submitting}
            aria-label={t('close')}
          >
            <X size={15} />
          </button>
        </div>

        {!draft && (
          <div className={styles.modeTabs} role="tablist" aria-label={t('modalImportTitle')}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'file'}
              className={`${styles.modeTab} ${mode === 'file' ? styles.modeTabActive : ''}`}
              onClick={() => {
                setMode('file');
                setErrorMessage(null);
              }}
            >
              <FileUp size={14} />
              <span>{t('importTabFile')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'paste'}
              className={`${styles.modeTab} ${mode === 'paste' ? styles.modeTabActive : ''}`}
              onClick={() => {
                setMode('paste');
                setErrorMessage(null);
              }}
            >
              <ClipboardPaste size={14} />
              <span>{t('importTabPaste')}</span>
            </button>
          </div>
        )}

        {!draft && mode === 'file' && (
          <div
            className={`${styles.dropzone} ${dragging ? styles.dropzoneDragging : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.json,.md,.markdown,.txt"
              className={styles.hiddenInput}
              // The input sits inside the dropzone: without this, its programmatic click bubbles
              // back to the dropzone and calls input.click() again mid-dispatch, which stops the
              // file picker from opening in some browsers.
              onClick={(e) => e.stopPropagation()}
              onChange={handleFileChange}
            />
            <div className={styles.dropIconWrap}>
              {parsing ? <Loader2 size={20} className="animate-spin" /> : <FileUp size={20} />}
            </div>
            <div className={styles.dropTitle}>
              {parsing ? t('importParsing') : t('importDropTitle')}
            </div>
            <div className={styles.dropHint}>{t('importDropHint')}</div>
            <div className={styles.formatBadges} aria-hidden="true">
              {(['PDF', 'DOCX', 'JSON', 'MD', 'TXT'] as const).map((fmt) => (
                <span key={fmt} className={styles.formatBadge}>
                  {fmt}
                </span>
              ))}
            </div>
          </div>
        )}

        {!draft && mode === 'paste' && (
          <div className={styles.pasteWrap}>
            <textarea
              className={styles.textarea}
              placeholder={t('importPastePlaceholder')}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={handleParsePastedText}
                disabled={parsing}
              >
                {t('importParseBtn')}
              </button>
            </div>
          </div>
        )}

        {draft && (
          <>
            <div className={styles.fieldGroup}>
              <label htmlFor="import-cv-title-input" className={styles.fieldLabel}>
                {t('importTitleLabel')}
              </label>
              <input
                id="import-cv-title-input"
                type="text"
                className={styles.input}
                placeholder={t('importTitlePlaceholder')}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className={styles.summaryCard}>
              <div className={styles.summaryTop}>
                <div className={styles.summaryLabelRow}>
                  <span className={styles.metaPill}>
                    <FileCheck2 size={12} />
                    <span>{t('importPreviewHeading')}</span>
                  </span>
                  <span className={styles.metaPill}>
                    {SOURCE_FORMAT_LABELS[draft.sourceFormat]}
                  </span>
                  {draft.sourceFormat === 'ezcv-pdf' && (
                    <span className={`${styles.metaPill} ${styles.losslessPill}`}>
                      {t('importLosslessBadge')}
                    </span>
                  )}
                  <span className={styles.metaPill}>
                    {LOCALE_META[draft.detectedLanguage].nativeLabel}
                  </span>
                </div>
                <button
                  type="button"
                  className={styles.changeFileBtn}
                  onClick={handleResetDraft}
                  disabled={submitting}
                >
                  {t('importChangeFile')}
                </button>
              </div>

              <div>
                <div className={styles.candidateName}>
                  {draft.content.personalInfo.fullName || t('importUnnamed')}
                </div>
                {(draft.content.personalInfo.title ||
                  draft.content.personalInfo.email ||
                  draft.content.personalInfo.phone) && (
                  <div className={styles.candidateMeta}>
                    {draft.content.personalInfo.title && (
                      <span>{draft.content.personalInfo.title}</span>
                    )}
                    {draft.content.personalInfo.email && (
                      <span>{draft.content.personalInfo.email}</span>
                    )}
                    {draft.content.personalInfo.phone && (
                      <span>{draft.content.personalInfo.phone}</span>
                    )}
                  </div>
                )}
              </div>

              {sectionPreviews.length > 0 && (
                <div className={styles.countRow}>
                  {sectionPreviews.map((item) => (
                    <div key={item.key} className={styles.sectionPreviewRow}>
                      <div className={styles.sectionPreviewLeft}>
                        <span className={styles.sectionPreviewName}>{item.label}</span>
                        {item.preview && (
                          <span className={styles.sectionPreviewItems}>{item.preview}</span>
                        )}
                      </div>
                      <span className={styles.sectionPreviewCount}>{item.count}</span>
                    </div>
                  ))}
                </div>
              )}

              {draft.review?.missingContact && (
                <div className={styles.warningNote}>{t('importMissingContact')}</div>
              )}

              {draft.warnings.includes('low_structure') && (
                <div className={styles.warningNote}>{t('importLowStructureHint')}</div>
              )}

              {!draft.warnings.includes('low_structure') &&
                (draft.review?.notImported.length ?? 0) > 0 && (
                  <div className={styles.leftoversBox}>
                    <div className={styles.leftoversTitle}>
                      {t('importLeftoversTitle', {
                        count: draft.review!.notImported.length,
                      })}
                    </div>
                    <ul className={styles.leftoversList}>
                      {draft.review!.notImported.map((line, idx) => (
                        <li key={`${idx}-${line}`}>{line}</li>
                      ))}
                    </ul>
                    <label className={styles.leftoversCheck}>
                      <input
                        type="checkbox"
                        checked={keepLeftovers}
                        onChange={(e) => setKeepLeftovers(e.target.checked)}
                      />
                      <span>{t('importKeepLeftovers')}</span>
                    </label>
                  </div>
                )}
            </div>
          </>
        )}

        {errorMessage && (
          <div className={styles.errorBox} role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className={styles.modalFooter}>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={submitting}
          >
            {t('cancel')}
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={!draft || !title.trim() || submitting || parsing}
          >
            {submitting ? t('importImportingBtn') : t('importConfirmBtn')}
          </button>
        </div>
      </form>
    </div>
  );
}
