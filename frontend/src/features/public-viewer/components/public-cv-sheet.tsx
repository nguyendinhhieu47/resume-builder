'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Download } from 'lucide-react';

import { Button } from '@/components/button';
import { LinkButton } from '@/components/link-button';
import type { CvDetail } from '@/contracts/cv.contract';
import { A4CanvasPreview, downloadTypstPdf } from '@/features/cv-workbench';
import { useMediaQuery } from '@/lib/use-media-query';

import styles from './public-viewer.module.css';

const CREATE_HREF = '/dashboard?create=1';
/** Below this the download sits in a bar under the sheet instead of in the top bar. */
const PHONE_QUERY = '(max-width: 639px)';

interface PublicCvSheetProps {
  cv: CvDetail;
  username: string;
  /** Set after the password gate, whose focused control is gone by now. */
  focusTitle: boolean;
}

export function PublicCvSheet({ cv, username, focusTitle }: PublicCvSheetProps) {
  const t = useTranslations('workspace.publicViewer');
  const [zoom, setZoom] = useState(0.95);
  const [downloading, setDownloading] = useState(false);
  const isPhone = useMediaQuery(PHONE_QUERY);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusTitle) titleRef.current?.focus();
  }, [focusTitle]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadTypstPdf(cv);
    } catch {
      window.print();
    } finally {
      setDownloading(false);
    }
  };

  const download = (
    <Button
      size={isPhone ? 'l' : 'm'}
      icon={<Download />}
      isLoading={downloading}
      onPress={() => void handleDownload()}
      className={styles.download}
    >
      {downloading ? t('compilingPdf') : t('downloadPdf')}
    </Button>
  );

  return (
    <div className={styles.viewer}>
      <header className={styles.topBar}>
        <Link href="/" className={styles.logo} aria-label={t('backToHome')}>
          Ez
        </Link>
        <div className={styles.heading}>
          <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
            {cv.title}
          </h1>
          <p className={styles.meta}>
            <span>{t('sharedBy', { username })}</span>
            <span>{t('views', { count: cv.viewCount ?? 0 })}</span>
            <span>{t('downloads', { count: cv.downloadCount ?? 0 })}</span>
          </p>
        </div>
        {!isPhone && (
          <div className={styles.topActions}>
            <LinkButton href={CREATE_HREF} variant="text">
              {t('createOwn')}
            </LinkButton>
            {download}
          </div>
        )}
      </header>

      <div className={styles.sheet}>
        <A4CanvasPreview builder={{ cv, zoom, setZoom }} />
      </div>

      {isPhone && (
        <div className={styles.bottomBar}>
          {download}
          <p className={styles.madeWith}>
            {t('madeWith')}{' '}
            <Link href={CREATE_HREF} className={styles.createLink}>
              {t('createOwn')}
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
