'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Download } from 'lucide-react';

import { LinkButton } from '@/components/link-button';
import { LogoMark } from '@/components/logo-mark';
import { NativeButton } from '@/components/native-button';
import { useMediaQuery } from '@/lib/use-media-query';

import { useFillBelow } from '../hooks/use-fill-below';
import styles from './public-viewer.module.css';

const CREATE_HREF = '/dashboard?create=1';
/** Below this the download sits in a bar under the sheet instead of in the top bar. */
const PHONE_QUERY = '(max-width: 639px)';

export interface SheetProps {
  username: string;
  /** Set after a screen with a control, such as the gate, whose focus is gone by now. */
  focusTitle: boolean;
}

interface ViewerFrameProps extends SheetProps {
  title: string;
  views: number;
  download: () => Promise<void>;
  canDownload?: boolean;
  /** The preview of the document. */
  children: ReactNode;
}

export function ViewerFrame({
  title,
  views,
  username,
  focusTitle,
  download,
  canDownload = true,
  children,
}: ViewerFrameProps) {
  const t = useTranslations('workspace.publicViewer');
  const [downloading, setDownloading] = useState(false);
  const isPhone = useMediaQuery(PHONE_QUERY);
  const fillBelow = useFillBelow();
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusTitle) titleRef.current?.focus();
  }, [focusTitle]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await download();
    } catch {
      window.print();
    } finally {
      setDownloading(false);
    }
  };

  const downloadButton = (
    <NativeButton
      size={isPhone ? 'l' : 'm'}
      icon={<Download />}
      isLoading={downloading}
      disabled={!canDownload}
      onClick={() => void handleDownload()}
      className={styles.download}
    >
      {downloading ? t('compilingPdf') : t('downloadPdf')}
    </NativeButton>
  );

  return (
    <div ref={fillBelow} className={styles.viewer}>
      <header className={styles.topBar}>
        <Link href="/" className={styles.logo} aria-label={t('backToHome')}>
          <LogoMark size={34} />
        </Link>
        <div className={styles.heading}>
          <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
            {title}
          </h1>
          <p className={styles.meta}>
            <span>{t('sharedBy', { username })}</span>
            <span>{t('views', { count: views })}</span>
          </p>
        </div>
        {!isPhone && (
          <div className={styles.topActions}>
            <LinkButton href={CREATE_HREF} variant="text">
              {t('createOwn')}
            </LinkButton>
            {downloadButton}
          </div>
        )}
      </header>

      <div className={styles.sheet}>{children}</div>

      {isPhone && (
        <div className={styles.bottomBar}>
          {downloadButton}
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
