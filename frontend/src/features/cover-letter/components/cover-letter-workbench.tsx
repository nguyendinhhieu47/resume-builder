'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  Download,
  ChevronDown,
  Sparkles,
  RefreshCw,
  Plus,
  Trash2,
} from 'lucide-react';
import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import type { CvDetail } from '@/contracts/cv.contract';
import { PdfLiveCanvas } from '@/components/pdf-live-canvas';
import { generateCoverLetterPdfBlob } from '@/lib/pdf-engine/cover-letter-pdf-document';
import {
  clearAllWorkspaceClientData,
  createDefaultCoverLetterContent,
  createWorkspaceDocument,
  fetchWorkspaceDocumentById,
  readScopedJson,
  toCoverLetterDetail,
  updateWorkspaceDocument,
  WORKSPACE_KEYS,
  writeScopedJson,
} from '@/lib/workspace-store';
import { getByokKey, migrateLegacyApiKey } from '@/lib/ai/byok-key-store';
import { subscribeAuthBroadcast } from '@/lib/auth/client-session';
import { ensureSession } from '@/lib/auth/ensure-session';
import {
  downloadCoverLetterPdf,
  exportCoverLetterJson,
  exportCoverLetterMarkdown,
  exportCoverLetterWord,
} from '../lib/export-cover-letter';
import styles from './cover-letter-workbench.module.css';
import { CoverLetterMobileNav, type CoverLetterMobileView } from './cover-letter-mobile-nav';

interface CoverLetterWorkbenchProps {
  documentId?: string;
}

export function CoverLetterWorkbench({ documentId }: CoverLetterWorkbenchProps) {
  const router = useRouter();
  const t = useTranslations('workspace.coverLetter');
  const tDesign = useTranslations('workbench.design');
  const tCanvas = useTranslations('workbench.canvas');
  const tToolbar = useTranslations('workbench.toolbar');

  const [letter, setLetter] = useState<CoverLetterDetail>(() => ({
    id: documentId || '00000000-0000-0000-0000-000000000099',
    docType: 'cover_letter',
    title: 'Software Engineer Cover Letter',
    slug: 'software-engineer-cover-letter',
    templateId: 'harvard-ats-clean',
    designConfig: {
      paperSize: 'a4',
      fontFamily: 'serif',
      fontSize: 10.5,
      lineHeight: 0.65,
      primaryColor: '#1e293b',
      marginMm: 20,
      sidebarPosition: 'left',
    },
    content: createDefaultCoverLetterContent(),
    isPublic: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));

  const [hydrated, setHydrated] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [zoom, setZoom] = useState(0.88);
  const [jdContext, setJdContext] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [renderingPdf, setRenderingPdf] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  // Phones and portrait tablets show one part at a time (see CoverLetterMobileNav).
  const [mobileView, setMobileView] = useState<CoverLetterMobileView>('edit');

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      void (async () => {
        if (documentId) {
          const found = await fetchWorkspaceDocumentById(documentId);
          if (found) {
            setLetter(toCoverLetterDetail(found));
            setHydrated(true);
            return;
          }
        }
        const parsed = readScopedJson<CoverLetterDetail | null>(
          WORKSPACE_KEYS.coverLetterDraft,
          null
        );
        if (parsed?.content?.sender) {
          setLetter(parsed);
        }
        setHydrated(true);
      })();
    });
    return () => window.cancelAnimationFrame(id);
  }, [documentId]);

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

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      writeScopedJson(WORKSPACE_KEYS.coverLetterDraft, letter);
      if (documentId) {
        void updateWorkspaceDocument(documentId, {
          title: letter.title,
          slug: letter.slug,
          templateId: letter.templateId,
          designConfig: letter.designConfig,
          content: letter.content,
        });
      }
      setSaveState('saved');
    }, 500);
    return () => window.clearTimeout(timer);
  }, [letter, hydrated, documentId]);

  const mutateLetter = (updater: (prev: CoverLetterDetail) => CoverLetterDetail) => {
    setSaveState('saving');
    setLetter((prev) => ({
      ...updater(prev),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSyncFromActiveCv = () => {
    try {
      const cv = readScopedJson<CvDetail | null>(WORKSPACE_KEYS.activeDraft, null);
      if (!cv) {
        notify(t('syncError'));
        return;
      }
      const pi = cv.content?.personalInfo;
      if (!pi) return;
      mutateLetter((prev) => ({
        ...prev,
        designConfig: cv.designConfig ?? prev.designConfig,
        content: {
          ...prev.content,
          sender: {
            fullName: pi.fullName || prev.content.sender.fullName,
            title: pi.title || prev.content.sender.title,
            email: pi.email || prev.content.sender.email,
            phone: pi.phone || prev.content.sender.phone,
            location: pi.location || prev.content.sender.location,
            website: pi.website || pi.linkedin || prev.content.sender.website,
          },
        },
      }));
      notify(t('syncSuccess'));
    } catch {
      notify(t('syncError'));
    }
  };

  const handleAiDraft = async () => {
    setAiGenerating(true);
    try {
      let provider = 'builtin';
      let apiKey = '';
      const cfg = readScopedJson<{ provider?: string; apiKey?: string }>(
        WORKSPACE_KEYS.aiSettings,
        {}
      );
      const { settings: persisted, migrated } = migrateLegacyApiKey(cfg);
      if (migrated) writeScopedJson(WORKSPACE_KEYS.aiSettings, persisted);
      if (cfg.provider) provider = cfg.provider;
      apiKey = getByokKey(provider);

      await ensureSession();
      const res = await fetch('/api/v1/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'draft_cover_letter',
          candidateName: letter.content.sender.fullName,
          roleTitle: letter.content.subject || letter.content.sender.title,
          company: letter.content.recipient.company,
          jobDescription: jdContext,
          text: letter.content.paragraphs.join(' '),
          provider,
          apiKey,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { result: string };
        const paras = data.result
          .split(/\n\s*\n/)
          .map((p) => p.trim())
          .filter(Boolean);
        if (paras.length > 0) {
          mutateLetter((prev) => ({
            ...prev,
            content: { ...prev.content, paragraphs: paras },
          }));
          notify(t('draftSuccess'));
          setAiGenerating(false);
          return;
        }
      }
      // Client fallback if backend offline
      const company = letter.content.recipient.company || 'your organization';
      const role = letter.content.sender.title || 'Software Engineer';
      mutateLetter((prev) => ({
        ...prev,
        content: {
          ...prev.content,
          paragraphs: [
            `I am writing to apply for the ${role} role at ${company}. With hands-on experience designing resilient systems and delivering user-facing features at scale, I am eager to bring disciplined execution to your team.`,
            `Throughout my recent projects, I focused on performance optimization, clean API contracts, and reliable CI/CD delivery${jdContext ? ' directly aligned with the priorities outlined in your job description' : ''}.`,
            `Thank you for considering my application. I look forward to discussing how my engineering background can support ${company}'s goals.`,
          ],
        },
      }));
      notify(t('fallbackDraftSuccess'));
    } finally {
      setAiGenerating(false);
    }
  };

  const handleSaveToDashboard = async () => {
    if (documentId) {
      await updateWorkspaceDocument(documentId, {
        title: letter.title,
        designConfig: letter.designConfig,
        content: letter.content,
      });
      notify(t('saveSuccess'));
      return;
    }
    await createWorkspaceDocument({
      docType: 'cover_letter',
      title: letter.title,
      templateId: letter.templateId,
      designConfig: letter.designConfig,
      content: letter.content,
    });
    notify(t('addSuccess'));
  };

  const handleExportPdf = async () => {
    setExportOpen(false);
    setExportingPdf(true);
    try {
      await downloadCoverLetterPdf(letter);
      notify(t('pdfSuccess'));
    } catch {
      notify(t('pdfError'));
      window.setTimeout(() => window.print(), 350);
    } finally {
      setExportingPdf(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setRenderingPdf(true);
      generateCoverLetterPdfBlob(letter)
        .then((blob) => {
          if (!cancelled) setPdfBlob(blob);
        })
        .catch(() => undefined)
        .finally(() => {
          if (!cancelled) setRenderingPdf(false);
        });
    }, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [letter]);

  return (
    <div className={styles.root}>
      <header className={styles.toolbar}>
        <div className={styles.leftGroup}>
          <Link href="/dashboard" className={styles.backBtn} title={t('backDashboard')}>
            <ArrowLeft size={15} />
          </Link>
          <input
            type="text"
            className={styles.titleInput}
            value={letter.title}
            onChange={(e) =>
              mutateLetter((prev) => ({ ...prev, title: e.target.value }))
            }
            aria-label={t('titleAria')}
          />
          <span className={styles.statusText}>
            {saveState === 'saving' ? t('saving') : t('saved')}
          </span>
        </div>

        <div className={styles.rightGroup}>
          <button
            type="button"
            className="btn btn--secondary"
            style={{ fontSize: '11px', padding: '6px 12px' }}
            onClick={handleSyncFromActiveCv}
          >
            <RefreshCw size={12} />
            <span>{t('syncFromCv')}</span>
          </button>

          <button
            type="button"
            className="btn btn--secondary"
            style={{ fontSize: '11px', padding: '6px 12px' }}
            onClick={handleSaveToDashboard}
          >
            <span>{t('saveToDashboard')}</span>
          </button>

          <div className={styles.exportWrap}>
            <div style={{ display: 'inline-flex' }}>
              <button
                type="button"
                className="btn btn--primary"
                style={{
                  fontSize: '11px',
                  padding: '6px 14px',
                  borderTopRightRadius: 0,
                  borderBottomRightRadius: 0,
                }}
                onClick={handleExportPdf}
                disabled={exportingPdf}
              >
                <Download size={13} />
                <span>{exportingPdf ? t('compiling') : t('exportPdf')}</span>
              </button>
              <button
                type="button"
                className="btn btn--primary"
                style={{
                  fontSize: '11px',
                  padding: '6px 9px',
                  borderTopLeftRadius: 0,
                  borderBottomLeftRadius: 0,
                  borderLeft: '1px solid color-mix(in srgb, var(--md-sys-color-on-primary) 24%, transparent)',
                }}
                onClick={() => setExportOpen((o) => !o)}
                aria-label={t('moreFormatsAria')}
              >
                <ChevronDown size={13} />
              </button>
            </div>

            {exportOpen && (
              <div className={styles.exportMenu}>
                <button type="button" className={styles.exportItem} onClick={handleExportPdf}>
                  {t('exportPdf')}
                </button>
                <button
                  type="button"
                  className={styles.exportItem}
                  onClick={() => {
                    setExportOpen(false);
                    exportCoverLetterWord(letter);
                    notify(t('wordSuccess'));
                  }}
                >
                  {t('exportWord')}
                </button>
                <button
                  type="button"
                  className={styles.exportItem}
                  onClick={() => {
                    setExportOpen(false);
                    exportCoverLetterMarkdown(letter);
                  }}
                >
                  {tToolbar('exportMarkdown')}
                </button>
                <button
                  type="button"
                  className={styles.exportItem}
                  onClick={() => {
                    setExportOpen(false);
                    exportCoverLetterJson(letter);
                    notify(t('jsonSuccess'));
                  }}
                >
                  {t('exportJson')}
                </button>
                <button
                  type="button"
                  className={styles.exportItem}
                  onClick={() => {
                    setExportOpen(false);
                    window.print();
                  }}
                >
                  {t('print')}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className={styles.workspace} data-mobile-view={mobileView}>
        <aside className={styles.editorPane}>
          {/* AI Tailor Card */}
          <section className={`${styles.sectionCard} ${styles.aiCard}`}>
            <h2 className={styles.sectionTitle}>
              <span>{t('aiDraftTitle')}</span>
              <button
                type="button"
                className="btn btn--primary"
                style={{ fontSize: '11px', padding: '5px 12px' }}
                onClick={handleAiDraft}
                disabled={aiGenerating}
              >
                <Sparkles size={12} />
                <span>{aiGenerating ? t('generatingDraft') : t('generateDraft')}</span>
              </button>
            </h2>
            <textarea
              className={styles.textarea}
              placeholder={t('aiDraftPlaceholder')}
              value={jdContext}
              onChange={(e) => setJdContext(e.target.value)}
            />
          </section>

          {/* Sender */}
          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>{t('senderSection')}</h2>
            <div className={styles.grid2}>
              <div className={styles.field}>
                <label className={styles.label}>{t('senderName')}</label>
                <input
                  className={styles.input}
                  value={letter.content.sender.fullName}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      content: { ...p.content, sender: { ...p.content.sender, fullName: e.target.value } },
                    }))
                  }
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>{t('senderTitle')}</label>
                <input
                  className={styles.input}
                  value={letter.content.sender.title}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      content: { ...p.content, sender: { ...p.content.sender, title: e.target.value } },
                    }))
                  }
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>{t('senderEmail')}</label>
                <input
                  className={styles.input}
                  value={letter.content.sender.email}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      content: { ...p.content, sender: { ...p.content.sender, email: e.target.value } },
                    }))
                  }
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>{t('senderPhone')}</label>
                <input
                  className={styles.input}
                  value={letter.content.sender.phone}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      content: { ...p.content, sender: { ...p.content.sender, phone: e.target.value } },
                    }))
                  }
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>{t('senderLocation')}</label>
                <input
                  className={styles.input}
                  value={letter.content.sender.location}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      content: { ...p.content, sender: { ...p.content.sender, location: e.target.value } },
                    }))
                  }
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>{t('senderWebsite')}</label>
                <input
                  className={styles.input}
                  value={letter.content.sender.website}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      content: { ...p.content, sender: { ...p.content.sender, website: e.target.value } },
                    }))
                  }
                />
              </div>
            </div>
          </section>

          {/* Recipient & Meta */}
          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>{t('recipientSection')}</h2>
            <div className={styles.grid2}>
              <div className={styles.field}>
                <label className={styles.label}>{t('recipientName')}</label>
                <input
                  className={styles.input}
                  value={letter.content.recipient.name}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      content: { ...p.content, recipient: { ...p.content.recipient, name: e.target.value } },
                    }))
                  }
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>{t('recipientCompany')}</label>
                <input
                  className={styles.input}
                  value={letter.content.recipient.company}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      content: { ...p.content, recipient: { ...p.content.recipient, company: e.target.value } },
                    }))
                  }
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>{t('recipientTitle')}</label>
                <input
                  className={styles.input}
                  value={letter.content.recipient.title}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      content: { ...p.content, recipient: { ...p.content.recipient, title: e.target.value } },
                    }))
                  }
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>{t('date')}</label>
                <input
                  className={styles.input}
                  value={letter.content.date}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      content: { ...p.content, date: e.target.value },
                    }))
                  }
                />
              </div>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>{t('subject')}</label>
              <input
                className={styles.input}
                value={letter.content.subject}
                onChange={(e) =>
                  mutateLetter((p) => ({
                    ...p,
                    content: { ...p.content, subject: e.target.value },
                  }))
                }
              />
            </div>
          </section>

          {/* Body Paragraphs */}
          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>
              <span>{t('bodySection')}</span>
              <button
                type="button"
                className="btn btn--secondary"
                style={{ fontSize: '11px', padding: '4px 10px' }}
                onClick={() =>
                  mutateLetter((p) => ({
                    ...p,
                    content: {
                      ...p.content,
                      paragraphs: [...p.content.paragraphs, ''],
                    },
                  }))
                }
              >
                <Plus size={12} />
                <span>{t('addParagraph')}</span>
              </button>
            </h2>

            <div className={styles.field}>
              <label className={styles.label}>{t('greeting')}</label>
              <input
                className={styles.input}
                value={letter.content.greeting}
                onChange={(e) =>
                  mutateLetter((p) => ({
                    ...p,
                    content: { ...p.content, greeting: e.target.value },
                  }))
                }
              />
            </div>

            {letter.content.paragraphs.map((para, idx) => (
              <div key={idx} className={styles.field}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className={styles.label}>{t('paragraphLabel', { index: idx + 1 })}</label>
                  {letter.content.paragraphs.length > 1 && (
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                      aria-label={t('removeParagraph')}
                      onClick={() =>
                        mutateLetter((p) => ({
                          ...p,
                          content: {
                            ...p.content,
                            paragraphs: p.content.paragraphs.filter((_, i) => i !== idx),
                          },
                        }))
                      }
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <textarea
                  className={styles.textarea}
                  value={para}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      content: {
                        ...p.content,
                        paragraphs: p.content.paragraphs.map((old, i) =>
                          i === idx ? e.target.value : old
                        ),
                      },
                    }))
                  }
                />
              </div>
            ))}

            <div className={styles.field}>
              <label className={styles.label}>{t('signOff')}</label>
              <input
                className={styles.input}
                value={letter.content.signOff}
                onChange={(e) =>
                  mutateLetter((p) => ({
                    ...p,
                    content: { ...p.content, signOff: e.target.value },
                  }))
                }
              />
            </div>
          </section>

          {/* Typography & Accent */}
          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>{tDesign('title')}</h2>
            <div className={styles.grid2}>
              <div className={styles.field}>
                <label className={styles.label}>{tDesign('fontFamily')}</label>
                <select
                  className={styles.input}
                  value={letter.designConfig?.fontFamily || 'serif'}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      designConfig: {
                        paperSize: 'a4',
                        fontSize: 10.5,
                        lineHeight: 0.65,
                        primaryColor: '#1e293b',
                        marginMm: 20,
                        sidebarPosition: 'left',
                        ...p.designConfig,
                        fontFamily: e.target.value as 'serif' | 'sans' | 'mono',
                      },
                    }))
                  }
                >
                  <option value="serif">{tDesign('fontSerif')}</option>
                  <option value="sans">{tDesign('fontSans')}</option>
                  <option value="mono">{tDesign('fontMono')}</option>
                </select>
              </div>
              <div className={styles.field}>
                <label className={styles.label}>{tDesign('paperSize')}</label>
                <select
                  className={styles.input}
                  value={letter.designConfig?.paperSize || 'a4'}
                  onChange={(e) =>
                    mutateLetter((p) => ({
                      ...p,
                      designConfig: {
                        paperSize: e.target.value as 'a4' | 'letter',
                        fontSize: 10.5,
                        lineHeight: 0.65,
                        primaryColor: '#1e293b',
                        marginMm: 20,
                        sidebarPosition: 'left',
                        ...p.designConfig,
                      },
                    }))
                  }
                >
                  <option value="a4">{tDesign('paperA4')}</option>
                  <option value="letter">{tDesign('paperLetter')}</option>
                </select>
              </div>
            </div>
          </section>
        </aside>

        {/* Live PDF.js Cover Letter Preview (100% Identical to Exported PDF) */}
        <section className={styles.previewSection}>
          <PdfLiveCanvas
            blob={pdfBlob}
            rendering={renderingPdf}
            zoom={zoom}
            onZoomChange={setZoom}
            pageLabelFormatter={(current, total) => tCanvas('pageIndicator', { current, total })}
            labels={{
              zoomOut: tCanvas('zoomOut'),
              zoomIn: tCanvas('zoomIn'),
              resetZoom: tCanvas('resetZoom'),
              rendering: tCanvas('renderingStatus'),
              generatingPreview: tCanvas('generatingPreview'),
            }}
          />
        </section>
      </div>

      <CoverLetterMobileNav value={mobileView} onChange={setMobileView} />

      {toast && <div className={styles.toast}>{toast}</div>}
    </div>
  );
}
