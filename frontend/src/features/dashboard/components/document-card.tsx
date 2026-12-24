'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  Lock,
  Mail,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Share2,
  Trash2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatLocalizedDate } from '@/i18n/locales';
import {
  downloadStoredDocumentPdf,
  useDocumentThumbnail,
} from '@/lib/pdf-engine/pdf-thumbnail';
import { atsScoreStatus } from '@/lib/status-role';
import type { StoredDocumentRecord } from '@/lib/workspace-store';
import styles from './document-card.module.css';

interface DocumentCardProps {
  doc: StoredDocumentRecord;
  locale: string;
  username: string;
  layout: 'grid' | 'list';
  isTrash: boolean;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onWarm: (doc: StoredDocumentRecord) => void;
  onRename: (doc: StoredDocumentRecord) => void;
  onDuplicate: (id: string) => void;
  onShare: (doc: StoredDocumentRecord) => void;
  onTrash: (id: string) => void;
  onRestore: (id: string) => void;
}

interface CardActionMenuProps {
  doc: StoredDocumentRecord;
  editHref: string;
  publicPath: string;
  isTrash: boolean;
  isList: boolean;
  downloading: boolean;
  copied: boolean;
  onCloseMenu: () => void;
  onWarm: (doc: StoredDocumentRecord) => void;
  onRename: (doc: StoredDocumentRecord) => void;
  onDuplicate: (id: string) => void;
  onShare: (doc: StoredDocumentRecord) => void;
  onCopyLink: () => void;
  onDownloadPdf: () => void;
  onTrash: (id: string) => void;
  onRestore: (id: string) => void;
}

function CardActionMenu({
  doc,
  editHref,
  publicPath,
  isTrash,
  isList,
  downloading,
  copied,
  onCloseMenu,
  onWarm,
  onRename,
  onDuplicate,
  onShare,
  onCopyLink,
  onDownloadPdf,
  onTrash,
  onRestore,
}: CardActionMenuProps) {
  const t = useTranslations('workspace.dashboard');

  return (
    <div
      className={`${styles.menuDropdown} ${isList ? styles.menuDropdownList : ''}`}
      role="menu"
      data-card-menu="true"
      onClick={(e) => e.stopPropagation()}
    >
      {isTrash ? (
        <button
          type="button"
          className={styles.menuItem}
          role="menuitem"
          onClick={() => {
            onCloseMenu();
            onRestore(doc.id);
          }}
        >
          <RotateCcw size={14} />
          <span>{t('restore')}</span>
        </button>
      ) : (
        <>
          <Link
            href={editHref}
            className={styles.menuItem}
            role="menuitem"
            onMouseEnter={() => onWarm(doc)}
            onClick={onCloseMenu}
          >
            <ExternalLink size={14} />
            <span>{t('openEditor')}</span>
          </Link>

          <div className={styles.menuDivider} />

          <button
            type="button"
            className={styles.menuItem}
            role="menuitem"
            onClick={() => {
              onCloseMenu();
              onShare(doc);
            }}
          >
            <Share2 size={14} />
            <span>{t('shareTitle')}</span>
          </button>

          {doc.isPublic && (
            <>
              <button
                type="button"
                className={styles.menuItem}
                role="menuitem"
                onClick={onCopyLink}
              >
                {copied ? <Check size={14} /> : <Link2 size={14} />}
                <span>{copied ? t('copied') : t('copyShareLink')}</span>
              </button>

              <Link
                href={publicPath}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.menuItem}
                role="menuitem"
                onClick={onCloseMenu}
              >
                <Globe size={14} />
                <span>{t('openPublicView')}</span>
              </Link>
            </>
          )}

          <button
            type="button"
            className={styles.menuItem}
            role="menuitem"
            disabled={downloading}
            onClick={onDownloadPdf}
          >
            <Download size={14} />
            <span>{downloading ? '...' : t('downloadPdf')}</span>
          </button>

          <div className={styles.menuDivider} />

          <button
            type="button"
            className={styles.menuItem}
            role="menuitem"
            onClick={() => {
              onCloseMenu();
              onRename(doc);
            }}
          >
            <Pencil size={14} />
            <span>{t('rename')}</span>
          </button>

          <button
            type="button"
            className={styles.menuItem}
            role="menuitem"
            onClick={() => {
              onCloseMenu();
              onDuplicate(doc.id);
            }}
          >
            <Copy size={14} />
            <span>{t('duplicate')}</span>
          </button>

          <div className={styles.menuDivider} />

          <button
            type="button"
            className={`${styles.menuItem} ${styles.menuItemDanger}`}
            role="menuitem"
            onClick={() => {
              onCloseMenu();
              onTrash(doc.id);
            }}
          >
            <Trash2 size={14} />
            <span>{t('deleteTitle')}</span>
          </button>
        </>
      )}
    </div>
  );
}

export function DocumentCard({
  doc,
  locale,
  username,
  layout,
  isTrash,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onWarm,
  onRename,
  onDuplicate,
  onShare,
  onTrash,
  onRestore,
}: DocumentCardProps) {
  const t = useTranslations('workspace.dashboard');
  const cardRef = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || inView) return;
    if (typeof IntersectionObserver === 'undefined') {
      const id = window.requestAnimationFrame(() => setInView(true));
      return () => window.cancelAnimationFrame(id);
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          obs.disconnect();
        }
      },
      { rootMargin: '240px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [inView]);

  const { dataUrl } = useDocumentThumbnail(doc, locale, inView);

  const editHref =
    doc.docType === 'cover_letter'
      ? `/cover-letter-builder?id=${doc.id}`
      : `/cv-builder?id=${doc.id}`;
  const owner = doc.ownerUsername || username;
  const publicPath = `/r/${owner}/${doc.slug}`;
  const docTypeLabel =
    doc.docType === 'cover_letter' ? t('badgeCoverLetter') : t('badgeResume');

  const docTypeNode =
    doc.docType === 'cover_letter' ? (
      <span className={styles.metaPill} data-status="letter">
        {docTypeLabel}
      </span>
    ) : (
      <span>{docTypeLabel}</span>
    );

  const handleCopyLink = () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}${publicPath}`;
    void navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadStoredDocumentPdf(doc, locale);
    } finally {
      setDownloading(false);
      onCloseMenu();
    }
  };

  const previewNode = dataUrl ? (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={dataUrl} alt={doc.title} className={styles.previewImage} draggable={false} />
    </>
  ) : (
    <div className={styles.previewPlaceholder}>
      {doc.docType === 'cover_letter' ? <Mail size={24} /> : <FileText size={24} />}
    </div>
  );

  const statusBadge = doc.isPublic ? (
    <span className={`${styles.statusPill} ${styles.statusPillPublic}`}>
      {doc.hasSharePassword ? <Lock size={11} /> : <Globe size={11} />}
      <span>{t('badgePublic')}</span>
    </span>
  ) : (
    <span className={styles.statusPill}>{t('badgeDraft')}</span>
  );

  if (layout === 'list') {
    return (
      <article
        ref={cardRef}
        className={`${styles.listCard} ${menuOpen ? styles.cardMenuOpen : ''}`}
      >
        <div className={styles.listCardLeft}>
          {isTrash ? (
            <div className={styles.miniPreviewLink}>{previewNode}</div>
          ) : (
            <Link
              href={editHref}
              className={styles.miniPreviewLink}
              onMouseEnter={() => onWarm(doc)}
              onFocus={() => onWarm(doc)}
            >
              {previewNode}
            </Link>
          )}

          <div className={styles.cardInfo}>
            {isTrash ? (
              <h2 className={styles.cardTitle}>{doc.title}</h2>
            ) : (
              <Link
                href={editHref}
                className={`${styles.cardTitle} ${styles.cardTitleLink}`}
                onMouseEnter={() => onWarm(doc)}
                onFocus={() => onWarm(doc)}
              >
                {doc.title}
              </Link>
            )}
            <div className={styles.cardMeta}>
              {docTypeNode}
              <span>·</span>
              <span>{t('updatedAt', { date: formatLocalizedDate(doc.updatedAt, locale) })}</span>
              {doc.docType === 'resume' && typeof doc.atsScore === 'number' && (
                <>
                  <span>·</span>
                  <span className={styles.metaPill} data-status={atsScoreStatus(doc.atsScore)}>
                    {t('atsLabel', { score: doc.atsScore })}
                  </span>
                </>
              )}
            </div>
            <div className={styles.badgeRow}>{statusBadge}</div>
          </div>
        </div>

        <div className={styles.listCardActions} data-card-menu="true">
          {isTrash && (
            <button
              type="button"
              className={styles.restoreBtn}
              onClick={() => onRestore(doc.id)}
            >
              <RotateCcw size={11} />
              <span>{t('restore')}</span>
            </button>
          )}
          <button
            type="button"
            className={styles.listMenuTrigger}
            aria-label={t('moreActions')}
            aria-expanded={menuOpen}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu();
            }}
          >
            <MoreHorizontal size={16} />
          </button>

          {menuOpen && (
            <CardActionMenu
              doc={doc}
              editHref={editHref}
              publicPath={publicPath}
              isTrash={isTrash}
              isList
              downloading={downloading}
              copied={copied}
              onCloseMenu={onCloseMenu}
              onWarm={onWarm}
              onRename={onRename}
              onDuplicate={onDuplicate}
              onShare={onShare}
              onCopyLink={handleCopyLink}
              onDownloadPdf={() => void handleDownloadPdf()}
              onTrash={onTrash}
              onRestore={onRestore}
            />
          )}
        </div>
      </article>
    );
  }

  return (
    <article
      ref={cardRef}
      className={`${styles.card} ${menuOpen ? styles.cardMenuOpen : ''}`}
    >
      <div className={styles.previewStage}>
        {isTrash ? (
          <div className={styles.previewFrame}>{previewNode}</div>
        ) : (
          <Link
            href={editHref}
            className={`${styles.previewFrame} ${styles.previewFrameLink}`}
            onMouseEnter={() => onWarm(doc)}
            onFocus={() => onWarm(doc)}
            aria-label={doc.title}
          >
            {previewNode}
          </Link>
        )}

        <div data-card-menu="true">
          <button
            type="button"
            className={`${styles.menuTrigger} ${menuOpen ? styles.menuTriggerOpen : ''}`}
            aria-label={t('moreActions')}
            aria-expanded={menuOpen}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleMenu();
            }}
          >
            <MoreHorizontal size={16} />
          </button>

          {menuOpen && (
            <CardActionMenu
              doc={doc}
              editHref={editHref}
              publicPath={publicPath}
              isTrash={isTrash}
              isList={false}
              downloading={downloading}
              copied={copied}
              onCloseMenu={onCloseMenu}
              onWarm={onWarm}
              onRename={onRename}
              onDuplicate={onDuplicate}
              onShare={onShare}
              onCopyLink={handleCopyLink}
              onDownloadPdf={() => void handleDownloadPdf()}
              onTrash={onTrash}
              onRestore={onRestore}
            />
          )}
        </div>
      </div>

      <div className={styles.cardInfo}>
        {isTrash ? (
          <h2 className={styles.cardTitle}>{doc.title}</h2>
        ) : (
          <Link
            href={editHref}
            className={`${styles.cardTitle} ${styles.cardTitleLink}`}
            onMouseEnter={() => onWarm(doc)}
            onFocus={() => onWarm(doc)}
          >
            {doc.title}
          </Link>
        )}

        <div className={styles.cardMeta}>
          {docTypeNode}
          <span>·</span>
          <span>{t('updatedAt', { date: formatLocalizedDate(doc.updatedAt, locale) })}</span>
          {doc.docType === 'resume' && typeof doc.atsScore === 'number' && (
            <>
              <span>·</span>
              <span className={styles.metaPill} data-status={atsScoreStatus(doc.atsScore)}>
                {t('atsLabel', { score: doc.atsScore })}
              </span>
            </>
          )}
        </div>

        <div className={styles.badgeRow}>
          {statusBadge}
          {isTrash && (
            <button
              type="button"
              className={styles.restoreBtn}
              onClick={() => onRestore(doc.id)}
            >
              <RotateCcw size={11} />
              <span>{t('restore')}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
