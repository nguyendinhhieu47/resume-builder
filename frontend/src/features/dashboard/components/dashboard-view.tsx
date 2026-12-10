'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Plus,
  Mail,
  Upload,
  Search,
  LayoutGrid,
  List,
  Trash2,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { PillTabs } from '@/components/pill-tabs';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import type { IndustryPresetId } from '@/contracts/cv.contract';
import {
  LOCALE_META,
  SUPPORTED_LOCALES,
  resolveDocumentLanguage,
  type DocumentLanguage,
} from '@/i18n/locales';
import { createStarterCvForIndustry, getIndustryCopy } from '@/lib/resume-presets';
import { ApiError } from '@/lib/api-client';
import type { ImportedCvDraft } from '@/lib/cv-import';
import { detectCjkFontPack, warmPdfEngine } from '@/lib/pdf-engine/forme-client';
import {
  type StoredDocumentRecord,
  clearAllWorkspaceClientData,
  fetchWorkspaceDocuments,
  createWorkspaceDocument,
  updateWorkspaceDocument,
  softDeleteWorkspaceDocument,
  restoreWorkspaceDocument,
  duplicateWorkspaceDocument,
  createDefaultCoverLetterContent,
  readClientUserCookie,
} from '@/lib/workspace-store';
import { DocumentCard } from './document-card';
import { ImportCvModal } from './import-cv-modal';
import styles from './dashboard-view.module.css';

type DocFilter = 'all' | 'resume' | 'cover_letter' | 'trash';

export function DashboardView() {
  const locale = useLocale();
  const t = useTranslations('workspace.dashboard');
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const createParam = searchParams.get('create');
  const templateParam = searchParams.get('template');

  const filter: DocFilter =
    tabParam === 'resume' || tabParam === 'cover_letter' || tabParam === 'trash'
      ? tabParam
      : 'all';

  const handleFilterChange = useCallback(
    (next: DocFilter) => {
      router.replace(next === 'all' ? '/dashboard' : `/dashboard?tab=${next}`, {
        scroll: false,
      });
    },
    [router]
  );

  const [search, setSearch] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [docs, setDocs] = useState<StoredDocumentRecord[]>([]);
  const [trashedDocs, setTrashedDocs] = useState<StoredDocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [userSummary, setUserSummary] = useState<{ username?: string; name: string } | null>(null);

  const [shareDoc, setShareDoc] = useState<StoredDocumentRecord | null>(null);
  const [sharePassword, setSharePassword] = useState('');
  const [sharePasswordUnlocked, setSharePasswordUnlocked] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareSaving, setShareSaving] = useState(false);
  const [renameDoc, setRenameDoc] = useState<StoredDocumentRecord | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [newResumeModalOpen, setNewResumeModalOpen] = useState(false);
  const [selectedIndustry, setSelectedIndustry] = useState<IndustryPresetId>('general');
  const [selectedDocLang, setSelectedDocLang] = useState<DocumentLanguage>('auto');
  const [preselectedTemplateId, setPreselectedTemplateId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-card-menu="true"]')) {
        setOpenMenuId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId]);

  const reloadAll = useCallback(async () => {
    setLoading(true);
    try {
      let active = await fetchWorkspaceDocuments(false);
      const trash = await fetchWorkspaceDocuments(true);

      // Seed initial multi-industry starter CV in workspace if empty on first visit
      if (active.length === 0 && trash.length === 0) {
        const starter = createStarterCvForIndustry(
          'general',
          resolveDocumentLanguage('auto', locale)
        );
        const seeded = await createWorkspaceDocument({
          docType: 'resume',
          title: starter.title,
          templateId: starter.templateId,
          designConfig: starter.designConfig,
          content: starter.content,
        });
        active = [seeded];
      }

      setDocs(active);
      setTrashedDocs(trash);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAllWorkspaceClientData();
        router.replace('/login');
        return;
      }
    } finally {
      setLoading(false);
    }
  }, [locale, router]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setUserSummary(readClientUserCookie());
      void reloadAll();
    });
    return () => window.cancelAnimationFrame(id);
  }, [reloadAll]);

  useEffect(() => {
    if (createParam !== '1' && !templateParam) return;
    const id = window.requestAnimationFrame(() => {
      setPreselectedTemplateId(templateParam || null);
      setNewResumeModalOpen(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, [createParam, templateParam]);

  const handleCloseNewResumeModal = useCallback(() => {
    setNewResumeModalOpen(false);
    setPreselectedTemplateId(null);
    if (createParam || templateParam) {
      router.replace('/dashboard', { scroll: false });
    }
  }, [createParam, templateParam, router]);

  const handleCreateResume = () => {
    setPreselectedTemplateId(null);
    setNewResumeModalOpen(true);
  };

  const handleConfirmCreateResume = async (industry: IndustryPresetId) => {
    const chosenTemplateId = preselectedTemplateId;
    const docLang = resolveDocumentLanguage(selectedDocLang, locale);
    setNewResumeModalOpen(false);
    setPreselectedTemplateId(null);
    const starter = createStarterCvForIndustry(industry, docLang);
    const resumeCount = docs.filter((d) => d.docType === 'resume').length + 1;
    try {
      const created = await createWorkspaceDocument({
        docType: 'resume',
        title: `${starter.title} (${resumeCount})`,
        templateId: chosenTemplateId || starter.templateId,
        designConfig: starter.designConfig,
        content: starter.content,
      });
      router.push(`/cv-builder?id=${created.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAllWorkspaceClientData();
        router.replace('/login');
      }
    }
  };

  const handleCreateCoverLetter = async () => {
    const firstResume = docs.find((d) => d.docType === 'resume');
    try {
      const created = await createWorkspaceDocument({
        docType: 'cover_letter',
        title: `${t('defaultCoverLetterTitle')} (${docs.filter((d) => d.docType === 'cover_letter').length + 1})`,
        templateId: firstResume?.templateId || 'harvard-ats-clean',
        linkedResumeId: firstResume?.id ?? null,
        designConfig: firstResume?.designConfig,
        content: createDefaultCoverLetterContent(),
      });
      router.push(`/cover-letter-builder?id=${created.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAllWorkspaceClientData();
        router.replace('/login');
      }
    }
  };

  const handleConfirmImport = async (draft: ImportedCvDraft, title: string) => {
    try {
      const created = await createWorkspaceDocument({
        docType: 'resume',
        title: title.trim() || draft.title,
        templateId: draft.templateId || 'harvard-ats-clean',
        designConfig: draft.designConfig,
        content: draft.content,
      });
      setImportModalOpen(false);
      router.push(`/cv-builder?id=${created.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAllWorkspaceClientData();
        setImportModalOpen(false);
        router.replace('/login');
        return;
      }
      throw err;
    }
  };

  const handleDuplicate = async (id: string) => {
    await duplicateWorkspaceDocument(id);
    await reloadAll();
  };

  const handleTrash = async (id: string) => {
    await softDeleteWorkspaceDocument(id);
    await reloadAll();
  };

  const handleRestore = async (id: string) => {
    await restoreWorkspaceDocument(id);
    await reloadAll();
  };

  const handleSaveRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameDoc || !renameTitle.trim()) return;
    await updateWorkspaceDocument(renameDoc.id, { title: renameTitle.trim() });
    setRenameDoc(null);
    await reloadAll();
  };

  const handleTogglePublic = async (doc: StoredDocumentRecord, nextPublic: boolean) => {
    setShareSaving(true);
    setShareError(null);
    try {
      const updated = await updateWorkspaceDocument(doc.id, {
        isPublic: nextPublic,
        ...(sharePassword ? { sharePassword } : {}),
      });
      if (updated) {
        setShareDoc(updated);
        setDocs((prev) =>
          prev.map((d) => (d.id === doc.id || d.id === updated.id ? updated : d))
        );
      }
    } catch (err) {
      setShareError(
        err instanceof ApiError ? err.message : 'Unable to update share settings'
      );
    } finally {
      setShareSaving(false);
    }
  };

  const visibleItems = useMemo(() => {
    const source = filter === 'trash' ? trashedDocs : docs;
    return source.filter((item) => {
      const matchType =
        filter === 'all' || filter === 'trash' ? true : item.docType === filter;
      const q = search.trim().toLowerCase();
      const matchQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.templateId.toLowerCase().includes(q);
      return matchType && matchQuery;
    });
  }, [docs, trashedDocs, filter, search]);

  const tabItems = useMemo(
    () => [
      { id: 'all' as DocFilter, label: t('tabAll', { count: docs.length }) },
      {
        id: 'resume' as DocFilter,
        label: t('tabResumes', { count: docs.filter((d) => d.docType === 'resume').length }),
      },
      {
        id: 'cover_letter' as DocFilter,
        label: t('tabCoverLetters', {
          count: docs.filter((d) => d.docType === 'cover_letter').length,
        }),
      },
    ],
    [docs, t]
  );

  const warmForDoc = useCallback((doc: StoredDocumentRecord) => {
    const preferredLang =
      doc.designConfig?.documentLanguage &&
      doc.designConfig.documentLanguage !== 'auto'
        ? doc.designConfig.documentLanguage
        : undefined;
    const cjkPack = detectCjkFontPack(JSON.stringify(doc.content), preferredLang);
    warmPdfEngine('serif', cjkPack);
  }, []);

  const username = userSummary?.username || 'guest';

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <h1 className={styles.heroTitle}>{t('title')}</h1>
        </div>

        <div className={styles.heroActions}>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => setImportModalOpen(true)}
          >
            <Upload size={14} />
            <span>{t('importResume')}</span>
          </button>
          <button type="button" className="btn btn--secondary" onClick={handleCreateCoverLetter}>
            <Mail size={14} />
            <span>{t('newCoverLetter')}</span>
          </button>
          <button type="button" className="btn btn--primary prism-rim prism-rim--pill" onClick={handleCreateResume}>
            <Plus size={15} />
            <span>{t('newResume')}</span>
          </button>
        </div>
      </header>

      <div className={styles.toolbar}>
        {filter === 'trash' ? (
          <div className={styles.trashHeading}>
            <Trash2 size={14} />
            <span>{t('tabTrash', { count: trashedDocs.length })}</span>
          </div>
        ) : (
          <PillTabs
            items={tabItems}
            value={filter}
            onChange={handleFilterChange}
            ariaLabel={t('title')}
          />
        )}

        <div className={styles.rightTools}>
          <label className={styles.searchWrap}>
            <Search size={14} />
            <input
              type="search"
              name="workspace-document-search"
              autoComplete="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              className={styles.searchInput}
              placeholder={t('searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>

          <div className={styles.viewToggle} role="group" aria-label={t('gridView')}>
            <button
              type="button"
              className={`${styles.viewBtn} ${layout === 'grid' ? styles.viewBtnActive : ''}`}
              onClick={() => setLayout('grid')}
              title={t('gridView')}
            >
              <LayoutGrid size={14} />
            </button>
            <button
              type="button"
              className={`${styles.viewBtn} ${layout === 'list' ? styles.viewBtnActive : ''}`}
              onClick={() => setLayout('list')}
              title={t('listView')}
            >
              <List size={14} />
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <DelayedSkeletonContainer
          className={layout === 'grid' ? styles.grid : styles.list}
          ariaLabel={t('loadingDocs')}
        >
          {Array.from({ length: layout === 'grid' ? 6 : 5 }).map((_, idx) =>
            layout === 'grid' ? (
              <article
                key={idx}
                style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
                aria-hidden="true"
              >
                <div className={styles.skeletonPreview}>
                  <Skeleton width="100%" height="100%" radius={14} />
                </div>
                <Skeleton width={idx % 2 === 0 ? '72%' : '58%'} height={18} radius={6} />
                <Skeleton width={idx % 2 === 0 ? '54%' : '44%'} height={12} radius={4} />
                <Skeleton width={74} height={22} radius={9999} />
              </article>
            ) : (
              <article
                key={idx}
                className={`${styles.card} ${styles.cardList}`}
                aria-hidden="true"
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1 }}>
                  <div className={styles.badgeRow}>
                    <Skeleton width={68} height={20} radius={9999} />
                    <Skeleton width={88} height={20} radius={9999} />
                  </div>
                  <Skeleton width={idx % 2 === 0 ? '68%' : '54%'} height={20} radius={6} />
                  <Skeleton width={idx % 2 === 0 ? '52%' : '44%'} height={12} radius={4} />
                </div>
              </article>
            )
          )}
        </DelayedSkeletonContainer>
      ) : visibleItems.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>
            {filter === 'trash' ? t('trashEmpty') : t('noDocsFound')}
          </strong>
          <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            {filter === 'trash' ? t('trashHint') : t('emptyHint')}
          </span>
        </div>
      ) : (
        <div className={layout === 'grid' ? styles.grid : styles.list}>
          {visibleItems.map((doc) => (
            <DocumentCard
              key={doc.id}
              doc={doc}
              locale={locale}
              username={username}
              layout={layout}
              isTrash={filter === 'trash'}
              menuOpen={openMenuId === doc.id}
              onToggleMenu={() => setOpenMenuId((prev) => (prev === doc.id ? null : doc.id))}
              onCloseMenu={() => setOpenMenuId(null)}
              onWarm={warmForDoc}
              onRename={(target) => {
                setRenameDoc(target);
                setRenameTitle(target.title);
              }}
              onDuplicate={handleDuplicate}
              onShare={(target) => {
                setShareDoc(target);
                setSharePassword('');
                setSharePasswordUnlocked(false);
                setShareError(null);
              }}
              onTrash={handleTrash}
              onRestore={handleRestore}
            />
          ))}
        </div>
      )}

      {/* Import CV Modal */}
      {importModalOpen && (
        <ImportCvModal
          open={importModalOpen}
          onClose={() => setImportModalOpen(false)}
          onConfirmImport={handleConfirmImport}
        />
      )}

      {/* New Resume Industry Selector Modal */}
      {newResumeModalOpen && (
        <div
          className={styles.modalBackdrop}
          onClick={handleCloseNewResumeModal}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={`${styles.modalCard} ${styles.modalCardWide}`}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: 0 }}>{t('modalNewTitle')}</h3>
            {preselectedTemplateId ? (
              <div>
                <span className={styles.pillBadge}>
                  {t('templateChip', { templateId: preselectedTemplateId })}
                </span>
              </div>
            ) : null}

            <div className={styles.modalSection}>
              <span className={styles.modalSectionLabel}>{t('docLanguageLabel')}</span>
              <div className={styles.langPillRow}>
                <button
                  type="button"
                  onClick={() => setSelectedDocLang('auto')}
                  className={`${styles.langPill} ${selectedDocLang === 'auto' ? styles.langPillActive : ''}`}
                >
                  Auto ({LOCALE_META[resolveDocumentLanguage('auto', locale)].nativeLabel})
                </button>
                {SUPPORTED_LOCALES.map((code) => {
                  const active = selectedDocLang === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setSelectedDocLang(code)}
                      className={`${styles.langPill} ${active ? styles.langPillActive : ''}`}
                    >
                      {LOCALE_META[code].nativeLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={styles.modalSection}>
              <span className={styles.modalSectionLabel}>{t('industryLabel')}</span>
              <div className={styles.industryGrid}>
                {(['general', 'business', 'creative', 'tech', 'academic'] as IndustryPresetId[]).map(
                  (ind) => {
                    const copy = getIndustryCopy(ind, locale);
                    const active = selectedIndustry === ind;
                    return (
                      <button
                        key={ind}
                        type="button"
                        onClick={() => setSelectedIndustry(ind)}
                        className={`${styles.industryOption} ${active ? styles.industryOptionActive : ''}`}
                      >
                        {copy.label}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={handleCloseNewResumeModal}
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => void handleConfirmCreateResume(selectedIndustry)}
              >
                {t('createAndOpen')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {renameDoc && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setRenameDoc(null)}
          role="dialog"
          aria-modal="true"
        >
          <form
            className={styles.modalCard}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveRename}
          >
            <h3 style={{ margin: 0, fontSize: '18px', lineHeight: 1.35 }}>
              {t('modalRenameTitle')}
            </h3>
            <input
              type="text"
              className={styles.input}
              value={renameTitle}
              onChange={(e) => setRenameTitle(e.target.value)}
              autoFocus
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setRenameDoc(null)}
              >
                {t('cancel')}
              </button>
              <button type="submit" className="btn btn--primary">
                {t('saveTitle')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Public Share & Password Modal */}
      {shareDoc && (
        <div
          className={styles.modalBackdrop}
          onClick={() => {
            setShareDoc(null);
            setSharePasswordUnlocked(false);
            setShareError(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: 0, fontSize: '18px', lineHeight: 1.35 }}>
              {t('modalShareTitle')} — “{shareDoc.title}”
            </h3>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
              {t('modalShareSubtitle')}
            </p>

            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
              <input
                type="checkbox"
                checked={shareDoc.isPublic}
                disabled={shareSaving}
                onChange={(e) => void handleTogglePublic(shareDoc, e.target.checked)}
              />
              <span>
                {t('sharePublicToggle', {
                  username: shareDoc.ownerUsername || username,
                  slug: shareDoc.slug,
                })}
              </span>
            </label>

            <form
              autoComplete="off"
              style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}
              onSubmit={async (e) => {
                e.preventDefault();
                setShareSaving(true);
                setShareError(null);
                try {
                  const updated = await updateWorkspaceDocument(shareDoc.id, {
                    isPublic: true,
                    sharePassword,
                  });
                  if (updated) {
                    setShareDoc(updated);
                    setSharePassword('');
                    setDocs((prev) =>
                      prev.map((d) =>
                        d.id === shareDoc.id || d.id === updated.id ? updated : d
                      )
                    );
                  }
                } catch (err) {
                  setShareError(
                    err instanceof ApiError
                      ? err.message
                      : 'Unable to update share settings'
                  );
                } finally {
                  setShareSaving(false);
                }
              }}
            >
              <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                {t('sharePasswordLabel')}
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="password"
                  name="share-access-code"
                  autoComplete="new-password"
                  readOnly={!sharePasswordUnlocked}
                  onFocus={() => setSharePasswordUnlocked(true)}
                  onPointerDown={() => setSharePasswordUnlocked(true)}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  className={styles.input}
                  placeholder={t('sharePasswordPlaceholder')}
                  value={sharePassword}
                  onChange={(e) => setSharePassword(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn btn--secondary"
                  disabled={shareSaving}
                >
                  {t('saveShareSettings')}
                </button>
              </div>
            </form>

            {shareError && (
              <div style={{ fontSize: '12px', color: 'var(--p-status-gap)' }}>
                {shareError}
              </div>
            )}

            {shareDoc.isPublic && (
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  readOnly
                  className={styles.input}
                  value={`${typeof window !== 'undefined' ? window.location.origin : ''}/r/${shareDoc.ownerUsername || username}/${shareDoc.slug}`}
                />
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => {
                    const url = `${window.location.origin}/r/${shareDoc.ownerUsername || username}/${shareDoc.slug}`;
                    void navigator.clipboard.writeText(url);
                    setCopiedId(shareDoc.id);
                    setTimeout(() => setCopiedId(null), 2000);
                  }}
                >
                  {copiedId === shareDoc.id ? t('copied') : t('copyShareLink')}
                </button>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  setShareDoc(null);
                  setSharePasswordUnlocked(false);
                  setShareError(null);
                }}
              >
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
