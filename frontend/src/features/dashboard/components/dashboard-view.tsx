'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Plus,
  FileText,
  Mail,
  Search,
  LayoutGrid,
  List,
  Copy,
  Trash2,
  RotateCcw,
  Share2,
  ExternalLink,
  Lock,
  Globe,
  Pencil,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { PillTabs } from '@/components/pill-tabs';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import type { IndustryPresetId } from '@/contracts/cv.contract';
import {
  LOCALE_META,
  SUPPORTED_LOCALES,
  formatLocalizedDate,
  resolveDocumentLanguage,
  type DocumentLanguage,
} from '@/i18n/locales';
import { createStarterCvForIndustry, getIndustryCopy } from '@/lib/resume-presets';
import { detectCjkFontPack, warmPdfEngine } from '@/lib/pdf-engine/forme-client';
import {
  type StoredDocumentRecord,
  fetchWorkspaceDocuments,
  createWorkspaceDocument,
  updateWorkspaceDocument,
  softDeleteWorkspaceDocument,
  restoreWorkspaceDocument,
  duplicateWorkspaceDocument,
  createDefaultCoverLetterContent,
  readClientUserCookie,
} from '@/lib/workspace-store';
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
  const [renameDoc, setRenameDoc] = useState<StoredDocumentRecord | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [newResumeModalOpen, setNewResumeModalOpen] = useState(false);
  const [selectedIndustry, setSelectedIndustry] = useState<IndustryPresetId>('general');
  const [selectedDocLang, setSelectedDocLang] = useState<DocumentLanguage>('auto');
  const [preselectedTemplateId, setPreselectedTemplateId] = useState<string | null>(null);

  const reloadAll = useCallback(async () => {
    setLoading(true);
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
    setLoading(false);
  }, [locale]);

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
    const created = await createWorkspaceDocument({
      docType: 'resume',
      title: `${starter.title} (${resumeCount})`,
      templateId: chosenTemplateId || starter.templateId,
      designConfig: starter.designConfig,
      content: starter.content,
    });
    router.push(`/cv-builder?id=${created.id}`);
  };

  const handleCreateCoverLetter = async () => {
    const firstResume = docs.find((d) => d.docType === 'resume');
    const created = await createWorkspaceDocument({
      docType: 'cover_letter',
      title: `${t('defaultCoverLetterTitle')} (${docs.filter((d) => d.docType === 'cover_letter').length + 1})`,
      templateId: firstResume?.templateId || 'harvard-ats-clean',
      linkedResumeId: firstResume?.id ?? null,
      designConfig: firstResume?.designConfig,
      content: createDefaultCoverLetterContent(),
    });
    router.push(`/cover-letter-builder?id=${created.id}`);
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
    const updated = await updateWorkspaceDocument(doc.id, {
      isPublic: nextPublic,
      ...(sharePassword ? { sharePassword } : {}),
    });
    if (updated) {
      setShareDoc(updated);
      await reloadAll();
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
      { id: 'trash' as DocFilter, label: t('tabTrash', { count: trashedDocs.length }) },
    ],
    [docs, trashedDocs, t]
  );

  const username = userSummary?.username || 'guest';

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <h1 className={styles.heroTitle}>{t('title')}</h1>
          <p className={styles.heroSub}>{t('subtitle')}</p>
        </div>

        <div className={styles.heroActions}>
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
        <PillTabs
          items={tabItems}
          value={filter}
          onChange={handleFilterChange}
          ariaLabel={t('title')}
        />

        <div className={styles.rightTools}>
          <label className={styles.searchWrap}>
            <Search size={14} />
            <input
              type="text"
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
          {Array.from({ length: layout === 'grid' ? 6 : 5 }).map((_, idx) => (
            <article
              key={idx}
              className={`${styles.card} ${layout === 'list' ? styles.cardList : ''}`}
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
              <div className={styles.cardActions}>
                <Skeleton width={104} height={30} radius={9999} />
                <Skeleton width={30} height={30} radius={9999} />
                <Skeleton width={30} height={30} radius={9999} />
              </div>
            </article>
          ))}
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
          {visibleItems.map((doc) => {
            const editHref =
              doc.docType === 'cover_letter'
                ? `/cover-letter-builder?id=${doc.id}`
                : `/cv-builder?id=${doc.id}`;
            const owner = doc.ownerUsername || username;
            const publicPath = `/r/${owner}/${doc.slug}`;
            const warmForDoc = () => {
              const preferredLang =
                doc.designConfig?.documentLanguage &&
                doc.designConfig.documentLanguage !== 'auto'
                  ? doc.designConfig.documentLanguage
                  : undefined;
              const cjkPack = detectCjkFontPack(JSON.stringify(doc.content), preferredLang);
              warmPdfEngine('serif', cjkPack);
            };

            return (
              <article
                key={doc.id}
                className={`${styles.card} ${layout === 'list' ? styles.cardList : ''} prism-rim`}
              >
                <div>
                  <div className={styles.cardTop}>
                    <div className={styles.badgeRow}>
                      <span className={styles.pillBadge}>
                        {doc.docType === 'cover_letter' ? (
                          <>
                            <Mail size={11} /> {t('badgeCoverLetter')}
                          </>
                        ) : (
                          <>
                            <FileText size={11} /> {t('badgeResume')}
                          </>
                        )}
                      </span>
                      <span className={styles.pillBadge}>{doc.templateId}</span>
                      {doc.isPublic && (
                        <span className={`${styles.pillBadge} ${styles.pillBadgeLive}`}>
                          {doc.hasSharePassword ? <Lock size={10} /> : <Globe size={10} />}
                          {t('badgePublic')}
                        </span>
                      )}
                    </div>
                  </div>

                  <h2 className={styles.cardTitle}>{doc.title}</h2>
                  <div className={styles.cardMeta}>
                    <span>{t('updatedAt', { date: formatLocalizedDate(doc.updatedAt, locale) })}</span>
                    {doc.docType === 'resume' && typeof doc.atsScore === 'number' && (
                      <span>{t('atsLabel', { score: doc.atsScore })}</span>
                    )}
                    {doc.isPublic && (
                      <span>
                        {t('viewsDownloads', {
                          views: doc.viewCount,
                          downloads: doc.downloadCount,
                        })}
                      </span>
                    )}
                  </div>
                </div>

                <div className={styles.cardActions}>
                  {filter === 'trash' ? (
                    <button
                      type="button"
                      className={`${styles.pillAction} ${styles.pillActionPrimary}`}
                      onClick={() => handleRestore(doc.id)}
                    >
                      <RotateCcw size={12} />
                      <span>{t('restore')}</span>
                    </button>
                  ) : (
                    <>
                      <Link
                        href={editHref}
                        className={`${styles.pillAction} ${styles.pillActionPrimary}`}
                        onMouseEnter={warmForDoc}
                        onFocus={warmForDoc}
                      >
                        <span>{t('openEditor')}</span>
                      </Link>
                      <button
                        type="button"
                        className={styles.pillAction}
                        onClick={() => {
                          setRenameDoc(doc);
                          setRenameTitle(doc.title);
                        }}
                        title={t('rename')}
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        className={styles.pillAction}
                        onClick={() => handleDuplicate(doc.id)}
                        title={t('duplicate')}
                      >
                        <Copy size={12} />
                      </button>
                      <button
                        type="button"
                        className={styles.pillAction}
                        onClick={() => {
                          setShareDoc(doc);
                          setSharePassword('');
                        }}
                        title={t('shareTitle')}
                      >
                        <Share2 size={12} />
                        <span>{t('shareTitle')}</span>
                      </button>
                      {doc.isPublic && (
                        <Link
                          href={publicPath}
                          target="_blank"
                          className={styles.pillAction}
                          title={t('openPublicView')}
                        >
                          <ExternalLink size={12} />
                        </Link>
                      )}
                      <button
                        type="button"
                        className={styles.pillAction}
                        onClick={() => handleTrash(doc.id)}
                        title={t('deleteTitle')}
                      >
                        <Trash2 size={12} />
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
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
            className={styles.modalCard}
            style={{ maxWidth: '560px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: 0 }}>{t('modalNewTitle')}</h3>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
              {t('modalNewSubtitle')}
            </p>
            {preselectedTemplateId ? (
              <div>
                <span className={styles.pillBadge}>
                  {t('templateChip', { templateId: preselectedTemplateId })}
                </span>
              </div>
            ) : null}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {t('docLanguageLabel')}
              </span>
              <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                {t('docLanguageHint')}
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '2px' }}>
                <button
                  type="button"
                  onClick={() => setSelectedDocLang('auto')}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '9999px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border:
                      selectedDocLang === 'auto'
                        ? '1.5px solid var(--signal-accent)'
                        : '1px solid var(--border-secondary)',
                    background:
                      selectedDocLang === 'auto' ? 'var(--bg-elevated)' : 'var(--bg-sunken)',
                    color: 'var(--text-primary)',
                  }}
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
                      style={{
                        padding: '6px 12px',
                        borderRadius: '9999px',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: active
                          ? '1.5px solid var(--signal-accent)'
                          : '1px solid var(--border-secondary)',
                        background: active ? 'var(--bg-elevated)' : 'var(--bg-sunken)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {LOCALE_META[code].nativeLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {t('industryLabel')}
              </span>
              {(['general', 'business', 'creative', 'tech', 'academic'] as IndustryPresetId[]).map(
                (ind) => {
                  const copy = getIndustryCopy(ind, locale);
                  const active = selectedIndustry === ind;
                  return (
                    <button
                      key={ind}
                      type="button"
                      onClick={() => setSelectedIndustry(ind)}
                      style={{
                        textAlign: 'left',
                        padding: '10px 14px',
                        borderRadius: '12px',
                        border: active
                          ? '1.5px solid var(--signal-accent)'
                          : '1px solid var(--border-secondary)',
                        background: active ? 'var(--bg-elevated)' : 'var(--bg-sunken)',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '13px' }}>{copy.label}</div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {copy.description}
                      </div>
                    </button>
                  );
                }
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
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
            <h3 style={{ margin: 0 }}>{t('modalRenameTitle')}</h3>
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
          onClick={() => setShareDoc(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: 0 }}>{t('modalShareTitle')} — “{shareDoc.title}”</h3>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
              {t('modalShareSubtitle')}
            </p>

            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
              <input
                type="checkbox"
                checked={shareDoc.isPublic}
                onChange={(e) => handleTogglePublic(shareDoc, e.target.checked)}
              />
              <span>
                {t('sharePublicToggle', {
                  username: shareDoc.ownerUsername || username,
                  slug: shareDoc.slug,
                })}
              </span>
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                {t('sharePasswordLabel')}
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="password"
                  className={styles.input}
                  placeholder={t('sharePasswordPlaceholder')}
                  value={sharePassword}
                  onChange={(e) => setSharePassword(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={async () => {
                    const updated = await updateWorkspaceDocument(shareDoc.id, {
                      isPublic: true,
                      sharePassword,
                    });
                    if (updated) {
                      setShareDoc(updated);
                      setSharePassword('');
                      await reloadAll();
                    }
                  }}
                >
                  {t('saveShareSettings')}
                </button>
              </div>
            </div>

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
                onClick={() => setShareDoc(null)}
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
