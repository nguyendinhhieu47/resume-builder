'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Lock, FileDown, Eye } from 'lucide-react';
import {
  A4DocumentSkeleton,
  DelayedSkeletonContainer,
  Skeleton,
} from '@/components/skeleton';
import { A4CanvasPreview, SAMPLE_CV_DATA, downloadTypstPdf } from '@/features/cv-workbench';
import type { CvDetail } from '@/contracts/cv.contract';
import { getLocalDocuments, toCvDetail } from '@/lib/workspace-store';
import styles from './public-resume-view.module.css';

interface PublicResumeViewProps {
  username: string;
  slug: string;
}

export function PublicResumeView({ username, slug }: PublicResumeViewProps) {
  const t = useTranslations('workspace.publicViewer');
  const [cv, setCv] = useState<CvDetail | null>(null);
  const [lockedTitle, setLockedTitle] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(0.95);
  const [downloading, setDownloading] = useState(false);

  const loadDocument = useCallback(
    async (pwd?: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const headers: Record<string, string> = {};
        if (pwd) headers['X-Share-Password'] = pwd;
        const res = await fetch(
          `/api/proxy/public/${encodeURIComponent(username)}/${encodeURIComponent(slug)}`,
          { headers, cache: 'no-store' }
        );
        if (res.status === 403) {
          const body = await res.json().catch(() => ({}));
          setLockedTitle((body as { title?: string }).title || slug);
          if (pwd) setErrorMsg(t('incorrectPassword'));
          setLoading(false);
          return;
        }
        if (res.ok) {
          const doc = await res.json();
          setCv(toCvDetail(doc, SAMPLE_CV_DATA));
          setLockedTitle(null);
          setLoading(false);
          return;
        }
      } catch {
        // Fallback to local workspace mirror when running offline/local
      }

      const localMatch = getLocalDocuments().find(
        (d) => d.slug === slug && d.isPublic && !d.deletedAt
      );
      if (localMatch) {
        if (localMatch.hasSharePassword && localMatch.sharePasswordPlain) {
          if (pwd !== localMatch.sharePasswordPlain) {
            setLockedTitle(localMatch.title);
            if (pwd) setErrorMsg(t('incorrectPassword'));
            setLoading(false);
            return;
          }
        }
        setCv(toCvDetail(localMatch, SAMPLE_CV_DATA));
        setLockedTitle(null);
      } else {
        setErrorMsg(t('notFoundError'));
      }
      setLoading(false);
    },
    [username, slug, t]
  );

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      void loadDocument();
    });
    return () => window.cancelAnimationFrame(id);
  }, [loadDocument]);

  const handleDownload = async () => {
    if (!cv || downloading) return;
    setDownloading(true);
    try {
      await downloadTypstPdf(cv);
    } catch {
      window.print();
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <DelayedSkeletonContainer className={styles.wrapper} ariaLabel={t('loading')}>
        <div className={styles.topBar}>
          <div className={styles.metaGroup}>
            <Skeleton width={190} height={16} radius={5} />
            <Skeleton width={130} height={11} radius={4} />
          </div>
          <Skeleton width={132} height={36} radius={9999} />
        </div>
        <div style={{ width: 'min(794px, 100%)' }}>
          <A4DocumentSkeleton ariaLabel={t('loading')} />
        </div>
      </DelayedSkeletonContainer>
    );
  }

  if (lockedTitle) {
    return (
      <div className={styles.wrapper}>
        <form
          className={styles.gateCard}
          onSubmit={(e) => {
            e.preventDefault();
            void loadDocument(password);
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <Lock size={24} />
          </div>
          <h2 style={{ margin: 0, fontSize: '18px' }}>{t('protectedTitle')}</h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
            {t('protectedDesc', { title: lockedTitle })}
          </p>
          <input
            type="password"
            className={styles.input}
            placeholder={t('passwordPlaceholder')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
          {errorMsg && (
            <div style={{ fontSize: '12px', color: 'var(--p-status-gap)' }}>{errorMsg}</div>
          )}
          <button type="submit" className="btn btn--primary" style={{ width: '100%' }}>
            {t('unlock')}
          </button>
        </form>
      </div>
    );
  }

  if (!cv) {
    return (
      <div className={styles.wrapper}>
        <div className={styles.gateCard}>
          <h2 style={{ margin: 0, fontSize: '18px' }}>{t('notFoundTitle')}</h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
            {errorMsg || t('notFoundError')}
          </p>
          <Link href="/dashboard?create=1" className="btn btn--primary">
            {t('backToHome')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.topBar}>
        <div className={styles.metaGroup}>
          <h1 className={styles.docTitle}>{cv.title}</h1>
          <span className={styles.telemetry}>
            <Eye size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            {t('sharedBy', { username })} · {cv.viewCount ?? 1} / {cv.downloadCount ?? 0}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Link href="/dashboard?create=1" className="btn btn--secondary">
            {t('backToEzcv')}
          </Link>
          <button
            type="button"
            className="btn btn--primary"
            onClick={handleDownload}
            disabled={downloading}
          >
            <FileDown size={14} />
            <span>{downloading ? t('compilingPdf') : t('downloadPdf')}</span>
          </button>
        </div>
      </div>

      <div className={styles.previewFrame}>
        <A4CanvasPreview
          builder={{ cv, zoom, setZoom, xrayMode: false }}
        />
      </div>
    </div>
  );
}
