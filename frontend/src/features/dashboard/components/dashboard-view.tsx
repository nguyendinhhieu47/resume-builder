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
import { PillTabs } from '@/components/pill-tabs';
import type { IndustryPresetId } from '@/contracts/cv.contract';
import { createStarterCvForIndustry, getIndustryCopy } from '@/lib/resume-presets';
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
  const [preselectedTemplateId, setPreselectedTemplateId] = useState<string | null>(null);

  const reloadAll = useCallback(async () => {
    setLoading(true);
    let active = await fetchWorkspaceDocuments(false);
    const trash = await fetchWorkspaceDocuments(true);

    // Seed initial multi-industry starter CV in workspace if empty on first visit
    if (active.length === 0 && trash.length === 0) {
      const starter = createStarterCvForIndustry('general');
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
  }, []);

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
    setNewResumeModalOpen(false);
    setPreselectedTemplateId(null);
    const starter = createStarterCvForIndustry(industry);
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
      title: `Cover Letter (${docs.filter((d) => d.docType === 'cover_letter').length + 1})`,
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
      { id: 'all' as DocFilter, label: `All (${docs.length})` },
      {
        id: 'resume' as DocFilter,
        label: `Resumes (${docs.filter((d) => d.docType === 'resume').length})`,
      },
      {
        id: 'cover_letter' as DocFilter,
        label: `Cover Letters (${docs.filter((d) => d.docType === 'cover_letter').length})`,
      },
      { id: 'trash' as DocFilter, label: `Trash 30d (${trashedDocs.length})` },
    ],
    [docs, trashedDocs]
  );

  const username = userSummary?.username || 'guest';

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <h1 className={styles.heroTitle}>Documents</h1>
          <p className={styles.heroSub}>
            Create, organize, and share your resumes and cover letters.
          </p>
        </div>

        <div className={styles.heroActions}>
          <button type="button" className="btn btn--secondary" onClick={handleCreateCoverLetter}>
            <Mail size={14} />
            <span>New Cover Letter</span>
          </button>
          <button type="button" className="btn btn--primary prism-rim prism-rim--pill" onClick={handleCreateResume}>
            <Plus size={15} />
            <span>New Resume</span>
          </button>
        </div>
      </header>

      <div className={styles.toolbar}>
        <PillTabs
          items={tabItems}
          value={filter}
          onChange={handleFilterChange}
          ariaLabel="Document categories"
        />

        <div className={styles.rightTools}>
          <label className={styles.searchWrap}>
            <Search size={14} />
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Search title, slug, template..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>

          <div className={styles.viewToggle} role="group" aria-label="Layout mode">
            <button
              type="button"
              className={`${styles.viewBtn} ${layout === 'grid' ? styles.viewBtnActive : ''}`}
              onClick={() => setLayout('grid')}
              title="Grid view"
            >
              <LayoutGrid size={14} />
            </button>
            <button
              type="button"
              className={`${styles.viewBtn} ${layout === 'list' ? styles.viewBtnActive : ''}`}
              onClick={() => setLayout('list')}
              title="List view"
            >
              <List size={14} />
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className={styles.emptyState}>Loading documents...</div>
      ) : visibleItems.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>
            {filter === 'trash' ? 'Trash is empty' : 'No matching documents found'}
          </strong>
          <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            {filter === 'trash'
              ? 'Deleted resumes and cover letters stay recoverable here for 30 days.'
              : 'Create a new resume or cover letter to get started.'}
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
                            <Mail size={11} /> Cover Letter
                          </>
                        ) : (
                          <>
                            <FileText size={11} /> Resume
                          </>
                        )}
                      </span>
                      <span className={styles.pillBadge}>{doc.templateId}</span>
                      {doc.isPublic && (
                        <span className={`${styles.pillBadge} ${styles.pillBadgeLive}`}>
                          {doc.hasSharePassword ? <Lock size={10} /> : <Globe size={10} />}
                          Public
                        </span>
                      )}
                    </div>
                  </div>

                  <h2 className={styles.cardTitle}>{doc.title}</h2>
                  <div className={styles.cardMeta}>
                    <span>Updated {new Date(doc.updatedAt).toLocaleDateString()}</span>
                    {doc.docType === 'resume' && typeof doc.atsScore === 'number' && (
                      <span>· ATS {doc.atsScore}%</span>
                    )}
                    {doc.isPublic && (
                      <span>
                        · {doc.viewCount} views · {doc.downloadCount} downloads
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
                      <span>Restore</span>
                    </button>
                  ) : (
                    <>
                      <Link
                        href={editHref}
                        className={`${styles.pillAction} ${styles.pillActionPrimary}`}
                      >
                        <span>Open Editor</span>
                      </Link>
                      <button
                        type="button"
                        className={styles.pillAction}
                        onClick={() => {
                          setRenameDoc(doc);
                          setRenameTitle(doc.title);
                        }}
                        title="Rename"
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        className={styles.pillAction}
                        onClick={() => handleDuplicate(doc.id)}
                        title="Duplicate"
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
                        title="Public Share Settings"
                      >
                        <Share2 size={12} />
                        <span>Share</span>
                      </button>
                      {doc.isPublic && (
                        <Link
                          href={publicPath}
                          target="_blank"
                          className={styles.pillAction}
                          title="Open Public View"
                        >
                          <ExternalLink size={12} />
                        </Link>
                      )}
                      <button
                        type="button"
                        className={styles.pillAction}
                        onClick={() => handleTrash(doc.id)}
                        title="Move to 30-day Trash"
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
            style={{ maxWidth: '520px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: 0 }}>Create New Resume — Choose Your Field</h3>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
              EzCV tailors section order, headings, social links, and starter examples to your industry. You can switch anytime inside the editor.
            </p>
            {preselectedTemplateId ? (
              <div>
                <span className={styles.pillBadge}>
                  Selected Template: {preselectedTemplateId}
                </span>
              </div>
            ) : null}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
              {(['general', 'business', 'creative', 'tech', 'academic'] as IndustryPresetId[]).map(
                (ind) => {
                  const copy = getIndustryCopy(ind, 'en');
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
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => void handleConfirmCreateResume(selectedIndustry)}
              >
                Create Resume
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
            <h3 style={{ margin: 0 }}>Rename Document</h3>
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
                Cancel
              </button>
              <button type="submit" className="btn btn--primary">
                Save Title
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
            <h3 style={{ margin: 0 }}>Share “{shareDoc.title}”</h3>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Publish a read-only link with PDF download and optional password protection.
            </p>

            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
              <input
                type="checkbox"
                checked={shareDoc.isPublic}
                onChange={(e) => handleTogglePublic(shareDoc, e.target.checked)}
              />
              <span>Enable public link (`/r/{shareDoc.ownerUsername || username}/{shareDoc.slug}`)</span>
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                Optional Access Password {shareDoc.hasSharePassword ? '(Currently set)' : '(None)'}
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="password"
                  className={styles.input}
                  placeholder="Leave empty or enter new password..."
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
                  Apply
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
                  {copiedId === shareDoc.id ? 'Copied!' : 'Copy URL'}
                </button>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setShareDoc(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
