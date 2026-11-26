'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import {
  ArrowLeft,
  Columns,
  ShieldCheck,
  Download,
  History,
  LayoutTemplate,
  Palette,
  Undo2,
  Redo2,
  Upload,
  ChevronDown,
  FileText,
  FileCode,
  FileJson,
  Printer,
  X,
  Plus,
  Sparkles,
  Briefcase,
  Plug,
} from 'lucide-react';
import type { IndustryPresetId } from '@/contracts/cv.contract';
import { ConnectAgentDialog } from '@/features/agent-integrations';
import type { UseCvBuilderReturn } from '../hooks/use-cv-builder';
import {
  downloadTypstPdf,
  exportCvJson,
  exportCvMarkdown,
  exportCvWordDoc,
  parseImportedJsonToCv,
} from '../lib/export-utils';
import { getTemplateById } from '../lib/templates';
import { getIndustryCopy, resolveSectionHeading } from '@/lib/resume-presets';
import { LanguageSwitcher } from '@/components';
import styles from './builder-toolbar.module.css';

const INDUSTRY_OPTIONS: IndustryPresetId[] = ['general', 'business', 'creative', 'tech', 'academic'];

interface BuilderToolbarProps {
  builder: UseCvBuilderReturn;
}

export function BuilderToolbar({ builder }: BuilderToolbarProps) {
  const {
    cv,
    viewMode,
    setViewMode,
    atsResult,
    saveStatus,
    canUndo,
    canRedo,
    undo,
    redo,
    versions,
    createVersionSnapshot,
    restoreVersionSnapshot,
    importCvData,
    setIndustryPreset,
  } = builder;

  const locale = useLocale();
  const tWorkbench = useTranslations('workbench');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [connectDialogOpen, setConnectDialogOpen] = useState(false);
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 4000);
  };

  const handleDownloadPdf = async () => {
    setExportMenuOpen(false);
    setIsExportingPdf(true);
    try {
      const tplMeta = getTemplateById(cv.templateId);
      const design = cv.designConfig;
      const industryCopy = getIndustryCopy(design?.industry, locale);
      await downloadTypstPdf(cv, {
        templateName: tplMeta.name,
        summary: resolveSectionHeading('summary', design, tWorkbench('sections.basics'), locale),
        experience: resolveSectionHeading('experience', design, tWorkbench('sections.experience'), locale),
        education: resolveSectionHeading('education', design, tWorkbench('sections.education'), locale),
        skills: resolveSectionHeading('skills', design, tWorkbench('sections.skills'), locale),
        projects: resolveSectionHeading('projects', design, tWorkbench('sections.projects'), locale),
        languages: resolveSectionHeading('languages', design, tWorkbench('sections.languages'), locale),
        certifications: resolveSectionHeading('certifications', design, tWorkbench('sections.certifications'), locale),
        awards: resolveSectionHeading('awards', design, tWorkbench('sections.awards'), locale),
        volunteer: resolveSectionHeading('volunteer', design, tWorkbench('sections.volunteer'), locale),
        interests: resolveSectionHeading('interests', design, tWorkbench('sections.interests'), locale),
        references: resolveSectionHeading('references', design, tWorkbench('sections.references'), locale),
        present: tWorkbench('experience.present'),
        technologies: `${industryCopy.projectTagsLabel}:`,
        confidentialResume: tWorkbench('canvas.confidentialResume'),
        curriculumVitae: tWorkbench('canvas.curriculumVitae'),
      });
      showToast('PDF downloaded (100% matched with live preview)!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF render failed';
      showToast(`${msg} — Opening browser print fallback...`);
      window.setTimeout(() => window.print(), 400);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportedJsonToCv(text, cv);
      importCvData(imported);
      showToast('Imported resume JSON successfully');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid JSON file');
    }
  };

  const getScoreColor = (val: number) => {
    if (val >= 85) return 'var(--p-status-nominal)';
    if (val >= 65) return 'var(--p-status-partial)';
    return 'var(--p-status-gap)';
  };

  return (
    <>
      <header className={styles.toolbar} role="toolbar" aria-label="Resume Builder Toolbar">
        {/* Left: Back button, Title & Undo/Redo */}
        <div className={styles.leftGroup}>
          <Link
            href={builder.documentId ? '/dashboard' : '/'}
            className={styles.backBtn}
            title={builder.documentId ? 'Back to Dashboard' : tWorkbench('toolbar.backTitle')}
            id="toolbar-back-btn"
            aria-label={tWorkbench('toolbar.backTitle')}
          >
            <ArrowLeft size={15} />
          </Link>

          <div className={styles.divider} />

          <div className={styles.titleBlock}>
            <h2 className={styles.resumeTitle}>
              {cv.content.personalInfo.fullName || tWorkbench('experience.untitledRole')}
            </h2>
            <div className={styles.statusRow}>
              <span>
                {saveStatus === 'saving' ? 'Saving...' : tWorkbench('toolbar.savedLocally')}
              </span>
              <span className={styles.savedDot} />
            </div>
          </div>

          <div className={styles.divider} />

          <div className={styles.undoGroup}>
            <button
              type="button"
              className={styles.iconPillBtn}
              onClick={undo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              className={styles.iconPillBtn}
              onClick={redo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
            >
              <Redo2 size={14} />
            </button>
          </div>
        </div>

        {/* Center: 4 Mode Switcher Tabs (Write, Templates, Design, Check) */}
        <div className={styles.centerGroup}>
          <button
            type="button"
            className={`${styles.modeTab} ${viewMode === 'split' ? styles.modeTabActive : ''}`}
            onClick={() => setViewMode('split')}
            id="toolbar-tab-editor"
          >
            <Columns size={13} />
            <span>{tWorkbench('toolbar.editorPreview')}</span>
          </button>

          <button
            type="button"
            className={`${styles.modeTab} ${viewMode === 'templates' ? styles.modeTabActive : ''}`}
            onClick={() => setViewMode('templates')}
            id="toolbar-tab-templates"
          >
            <LayoutTemplate size={13} />
            <span>{tWorkbench('toolbar.templates')}</span>
          </button>

          <button
            type="button"
            className={`${styles.modeTab} ${viewMode === 'design' ? styles.modeTabActive : ''}`}
            onClick={() => setViewMode('design')}
            id="toolbar-tab-design"
          >
            <Palette size={13} />
            <span>Design</span>
          </button>

          <button
            type="button"
            className={`${styles.modeTab} ${viewMode === 'ai' ? styles.modeTabActive : ''}`}
            onClick={() => setViewMode('ai')}
            id="toolbar-tab-ai"
          >
            <Sparkles size={13} />
            <span>AI Tailor</span>
          </button>

          <button
            type="button"
            className={`${styles.modeTab} ${viewMode === 'ats' ? styles.modeTabActive : ''}`}
            onClick={() => setViewMode('ats')}
            id="toolbar-tab-check"
          >
            <ShieldCheck size={13} />
            <span>{tWorkbench('toolbar.check')}</span>
          </button>
        </div>

        {/* Right: Score, Import, History & Export Dropdown */}
        <div className={styles.rightGroup}>
          <label className={styles.industrySelectWrap} title={tWorkbench('sections.industryLabel')}>
            <Briefcase size={12} />
            <select
              className={styles.industrySelect}
              value={cv.designConfig?.industry || 'general'}
              onChange={(e) => setIndustryPreset(e.target.value as IndustryPresetId)}
              aria-label={tWorkbench('sections.industryLabel')}
              id="toolbar-industry-select"
            >
              {INDUSTRY_OPTIONS.map((pid) => (
                <option key={pid} value={pid}>
                  {getIndustryCopy(pid, locale).shortLabel}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className={styles.scorePill}
            onClick={() => setViewMode(viewMode === 'ats' ? 'split' : 'ats')}
            title={tWorkbench('check.title')}
          >
            <span style={{ color: 'var(--text-tertiary)' }}>{tWorkbench('toolbar.atsScore')}:</span>
            <span
              className={styles.scorePillValue}
              style={{ color: getScoreColor(atsResult.score) }}
            >
              {atsResult.score}/100
            </span>
          </button>

          <LanguageSwitcher style={{ height: '28px', padding: '0 10px', fontSize: '11px' }} />

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
          <button
            type="button"
            className="btn btn--secondary"
            style={{ fontSize: '11px', padding: '6px 12px', gap: '5px' }}
            onClick={() => fileInputRef.current?.click()}
            title="Import EzCV JSON or JSON Resume"
          >
            <Upload size={12} />
            <span>Import</span>
          </button>

          <button
            type="button"
            className="btn btn--secondary"
            style={{ fontSize: '11px', padding: '6px 12px', gap: '5px' }}
            onClick={() => setConnectDialogOpen(true)}
            title={tWorkbench('toolbar.connectAgent')}
            id="toolbar-connect-agent-btn"
          >
            <Plug size={12} />
            <span>{tWorkbench('toolbar.connectAgent')}</span>
          </button>

          <button
            type="button"
            className="btn btn--secondary"
            style={{ fontSize: '11px', padding: '6px 12px', gap: '5px' }}
            onClick={() => setHistoryModalOpen(true)}
            title={tWorkbench('toolbar.history')}
            id="toolbar-history-btn"
          >
            <History size={12} />
            <span>
              {tWorkbench('toolbar.history')} ({versions.length})
            </span>
          </button>

          <div className={styles.exportDropdownWrap}>
            <div className={styles.splitBtnGroup}>
              <button
                type="button"
                className="btn btn--primary"
                style={{
                  fontSize: '11px',
                  padding: '6px 14px',
                  borderTopRightRadius: 0,
                  borderBottomRightRadius: 0,
                }}
                onClick={handleDownloadPdf}
                disabled={isExportingPdf}
                title={tWorkbench('toolbar.exportPdf')}
              >
                <Download size={13} />
                <span>{isExportingPdf ? 'Compiling...' : tWorkbench('toolbar.exportPdf')}</span>
              </button>
              <button
                type="button"
                className="btn btn--primary"
                style={{
                  fontSize: '11px',
                  padding: '6px 9px',
                  borderTopLeftRadius: 0,
                  borderBottomLeftRadius: 0,
                  borderLeft: '1px solid rgba(0,0,0,0.18)',
                }}
                onClick={() => setExportMenuOpen((o) => !o)}
                aria-label="More export formats"
              >
                <ChevronDown size={13} />
              </button>
            </div>

            {exportMenuOpen && (
              <div className={styles.exportMenu}>
                <button type="button" className={styles.exportMenuItem} onClick={handleDownloadPdf}>
                  <Download size={13} />
                  <span>PDF Document (ATS Vector)</span>
                </button>
                <button
                  type="button"
                  className={styles.exportMenuItem}
                  onClick={() => {
                    setExportMenuOpen(false);
                    exportCvWordDoc(cv);
                  }}
                >
                  <FileText size={13} />
                  <span>Word Document (.doc)</span>
                </button>
                <button
                  type="button"
                  className={styles.exportMenuItem}
                  onClick={() => {
                    setExportMenuOpen(false);
                    exportCvMarkdown(cv);
                  }}
                >
                  <FileCode size={13} />
                  <span>Markdown (.md)</span>
                </button>
                <button
                  type="button"
                  className={styles.exportMenuItem}
                  onClick={() => {
                    setExportMenuOpen(false);
                    exportCvJson(cv);
                  }}
                >
                  <FileJson size={13} />
                  <span>EzCV JSON Backup (.json)</span>
                </button>
                <button
                  type="button"
                  className={styles.exportMenuItem}
                  onClick={() => {
                    setExportMenuOpen(false);
                    window.print();
                  }}
                >
                  <Printer size={13} />
                  <span>Browser Print</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {(toastMsg || builder.remoteNotice) && (
        <div className={styles.toast} role="status" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span>
            {toastMsg ||
              tWorkbench('agent.updatedToast', {
                client: builder.remoteNotice?.clientName || 'MCP Agent',
              })}
          </span>
          {builder.remoteNotice && !toastMsg ? (
            <button
              type="button"
              onClick={builder.clearRemoteNotice}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
              aria-label="Dismiss"
            >
              <X size={12} />
            </button>
          ) : null}
        </div>
      )}

      <ConnectAgentDialog
        open={connectDialogOpen}
        onClose={() => setConnectDialogOpen(false)}
        documentId={builder.documentId}
        ensureDocumentId={builder.ensurePersistedDocument}
      />

      {historyModalOpen && (
        <div className={styles.modalBackdrop} onClick={() => setHistoryModalOpen(false)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3>Version History</h3>
              <button
                type="button"
                className={styles.iconPillBtn}
                onClick={() => setHistoryModalOpen(false)}
              >
                <X size={14} />
              </button>
            </div>

            <div className={styles.snapshotForm}>
              <input
                type="text"
                className={styles.snapshotInput}
                placeholder="Name this version (e.g. Tailored for Backend Role)"
                value={snapshotLabel}
                onChange={(e) => setSnapshotLabel(e.target.value)}
              />
              <button
                type="button"
                className="btn btn--primary"
                style={{ padding: '8px 16px', fontSize: '12px' }}
                onClick={() => {
                  createVersionSnapshot(snapshotLabel);
                  setSnapshotLabel('');
                }}
              >
                <Plus size={13} />
                <span>Save Version</span>
              </button>
            </div>

            <div className={styles.versionList}>
              {versions.length === 0 ? (
                <p className={styles.emptyVersions}>
                  No saved snapshots yet. Save a version before tailoring your CV for a specific job.
                </p>
              ) : (
                versions.map((ver) => (
                  <div key={ver.id} className={styles.versionRow}>
                    <div>
                      <div className={styles.versionLabel}>{ver.label}</div>
                      <div className={styles.versionMeta}>
                        {new Date(ver.createdAt).toLocaleString()} · {ver.templateId}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      style={{ padding: '6px 14px', fontSize: '11px' }}
                      onClick={() => {
                        restoreVersionSnapshot(ver.id);
                        setHistoryModalOpen(false);
                        showToast(`Restored "${ver.label}"`);
                      }}
                    >
                      Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
