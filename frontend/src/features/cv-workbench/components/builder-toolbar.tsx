'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Menu,
  Globe,
  Check,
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
import { LanguageSwitcher, PillTabs, type PillTabItem } from '@/components';
import styles from './builder-toolbar.module.css';

const INDUSTRY_OPTIONS: IndustryPresetId[] = ['general', 'business', 'creative', 'tech', 'academic'];

type ToolbarModeId = 'split' | 'templates' | 'design' | 'ai' | 'ats';

interface BuilderToolbarProps {
  builder: UseCvBuilderReturn;
}

export function BuilderToolbar({ builder }: BuilderToolbarProps) {
  const {
    cv,
    viewMode,
    setViewMode,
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
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [industrySubmenuOpen, setIndustrySubmenuOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [connectDialogOpen, setConnectDialogOpen] = useState(false);
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!moreMenuOpen && !exportMenuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
        setIndustrySubmenuOpen(false);
      }
      if (exportMenuOpen && exportMenuRef.current && !exportMenuRef.current.contains(target)) {
        setExportMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        setIndustrySubmenuOpen(false);
        setExportMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreMenuOpen, exportMenuOpen]);

  const modeTabs = useMemo<PillTabItem<ToolbarModeId>[]>(
    () => [
      { id: 'split', label: tWorkbench('toolbar.editorPreview'), icon: <Columns size={13} /> },
      { id: 'templates', label: tWorkbench('toolbar.templates'), icon: <LayoutTemplate size={13} /> },
      { id: 'design', label: tWorkbench('toolbar.design'), icon: <Palette size={13} /> },
      { id: 'ai', label: tWorkbench('toolbar.aiTailor'), icon: <Sparkles size={13} /> },
      { id: 'ats', label: tWorkbench('toolbar.check'), icon: <ShieldCheck size={13} /> },
    ],
    [tWorkbench]
  );

  const activeModeTab: ToolbarModeId = viewMode === 'preview' ? 'split' : viewMode;
  const currentIndustry: IndustryPresetId = cv.designConfig?.industry || 'general';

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

  return (
    <>
      <header className={styles.toolbar} role="toolbar" aria-label="Resume Builder Toolbar">
        {/* Left: Back button, Title & Undo/Redo */}
        <div className={styles.leftGroup}>
          <Link
            href="/dashboard"
            className={styles.backBtn}
            title="Back to Dashboard"
            id="toolbar-back-btn"
            aria-label="Back to Dashboard"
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

        {/* Center: Mode Switcher Tabs via shared PillTabs */}
        <div className={styles.centerWrap}>
          <PillTabs
            items={modeTabs}
            value={activeModeTab}
            onChange={setViewMode}
            size="compact"
            ariaLabel="Workspace views"
          />
        </div>

        {/* Right: History icon, Export split button & Hamburger menu */}
        <div className={styles.rightGroup}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />

          <button
            type="button"
            className={styles.iconPillBtn}
            onClick={() => setHistoryModalOpen(true)}
            title={`${tWorkbench('toolbar.history')} (${versions.length})`}
            aria-label={tWorkbench('toolbar.history')}
            id="toolbar-history-btn"
          >
            <History size={14} />
          </button>

          <div className={styles.exportDropdownWrap} ref={exportMenuRef}>
            <div className={`${styles.splitBtnGroup} prism-rim prism-rim--pill`}>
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
                onClick={() => {
                  setMoreMenuOpen(false);
                  setIndustrySubmenuOpen(false);
                  setExportMenuOpen((o) => !o);
                }}
                aria-label="More export formats"
                aria-expanded={exportMenuOpen}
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

          <div className={styles.moreMenuWrap} ref={moreMenuRef}>
            <button
              type="button"
              className={styles.iconPillBtn}
              onClick={() => {
                setExportMenuOpen(false);
                setMoreMenuOpen((o) => {
                  if (o) setIndustrySubmenuOpen(false);
                  return !o;
                });
              }}
              aria-label={tWorkbench('toolbar.moreOptions')}
              aria-expanded={moreMenuOpen}
              aria-haspopup="menu"
              title={tWorkbench('toolbar.moreOptions')}
              id="toolbar-more-btn"
            >
              <Menu size={15} />
            </button>

            {moreMenuOpen && (
              <div className={styles.moreMenu} role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className={styles.moreMenuSubTrigger}
                  onClick={() => setIndustrySubmenuOpen((open) => !open)}
                  aria-expanded={industrySubmenuOpen}
                  id="toolbar-industry-menu-btn"
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                    <Briefcase size={14} />
                    <span>{tWorkbench('sections.industryLabel')}</span>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span className={styles.moreMenuCurrentTag}>
                      {getIndustryCopy(currentIndustry, locale).shortLabel}
                    </span>
                    <ChevronDown
                      size={13}
                      className={industrySubmenuOpen ? styles.moreMenuChevronOpen : ''}
                    />
                  </span>
                </button>

                {industrySubmenuOpen && (
                  <div className={styles.moreMenuSubList}>
                    {INDUSTRY_OPTIONS.map((pid) => {
                      const isSelected = currentIndustry === pid;
                      return (
                        <button
                          key={pid}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isSelected}
                          className={`${styles.moreMenuSubItem} ${isSelected ? styles.moreMenuSubItemActive : ''}`}
                          onClick={() => {
                            setIndustryPreset(pid);
                            setIndustrySubmenuOpen(false);
                          }}
                        >
                          <span>{getIndustryCopy(pid, locale).shortLabel}</span>
                          {isSelected ? <Check size={13} /> : null}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className={styles.moreMenuDivider} />

                <div className={styles.moreMenuRow}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                    <Globe size={14} />
                    <span>{tWorkbench('toolbar.language')}</span>
                  </span>
                  <LanguageSwitcher style={{ height: '24px', padding: '0 8px', fontSize: '11px' }} />
                </div>

                <div className={styles.moreMenuDivider} />

                <button
                  type="button"
                  role="menuitem"
                  className={styles.exportMenuItem}
                  onClick={() => {
                    setMoreMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  title="Import EzCV JSON or JSON Resume"
                >
                  <Upload size={14} />
                  <span>{tWorkbench('toolbar.import')}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className={styles.exportMenuItem}
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setConnectDialogOpen(true);
                  }}
                  id="toolbar-connect-agent-btn"
                >
                  <Plug size={14} />
                  <span>{tWorkbench('toolbar.connectAgent')}</span>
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
