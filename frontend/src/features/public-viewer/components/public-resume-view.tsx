'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Lock, FileDown, Eye } from 'lucide-react';
import { A4CanvasPreview, SAMPLE_CV_DATA, downloadTypstPdf } from '@/features/cv-workbench';
import type { CvDetail } from '@/contracts/cv.contract';
import { getLocalDocuments, toCvDetail } from '@/lib/workspace-store';
import styles from './public-resume-view.module.css';

interface PublicResumeViewProps {
  username: string;
  slug: string;
}

export function PublicResumeView({ username, slug }: PublicResumeViewProps) {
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
          if (pwd) setErrorMsg('Incorrect access password');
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
            if (pwd) setErrorMsg('Incorrect access password');
            setLoading(false);
            return;
          }
        }
        setCv(toCvDetail(localMatch, SAMPLE_CV_DATA));
        setLockedTitle(null);
      } else {
        setErrorMsg('This public resume link does not exist or is no longer shared.');
      }
      setLoading(false);
    },
    [username, slug]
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
      <div className={styles.wrapper}>
        <div className={styles.gateCard}>Loading shared resume...</div>
      </div>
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
          <h2 style={{ margin: 0, fontSize: '18px' }}>Password Protected Resume</h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
            Enter the password provided by @{username} to view “{lockedTitle}”.
          </p>
          <input
            type="password"
            className={styles.input}
            placeholder="Access password..."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
          {errorMsg && (
            <div style={{ fontSize: '12px', color: 'var(--p-status-gap)' }}>{errorMsg}</div>
          )}
          <button type="submit" className="btn btn--primary" style={{ width: '100%' }}>
            Unlock Resume
          </button>
        </form>
      </div>
    );
  }

  if (!cv) {
    return (
      <div className={styles.wrapper}>
        <div className={styles.gateCard}>
          <h2 style={{ margin: 0, fontSize: '18px' }}>Resume Not Found</h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
            {errorMsg || 'This shared link may have been disabled by its owner.'}
          </p>
          <Link href="/dashboard?create=1" className="btn btn--primary">
            Create Your Own CV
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
            Shared by @{username} · {cv.viewCount ?? 1} views · {cv.downloadCount ?? 0} downloads
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Link href="/dashboard?create=1" className="btn btn--secondary">
            Build with EzCV
          </Link>
          <button
            type="button"
            className="btn btn--primary"
            onClick={handleDownload}
            disabled={downloading}
          >
            <FileDown size={14} />
            <span>{downloading ? 'Compiling PDF...' : 'Download PDF'}</span>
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
