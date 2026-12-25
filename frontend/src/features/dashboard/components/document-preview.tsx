'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Mail } from 'lucide-react';
import { useLocale } from 'next-intl';

import { cx } from '@/lib/cx';
import { useDocumentThumbnail } from '@/lib/pdf-engine/pdf-thumbnail';
import { withWholeContent, type StoredDocumentRecord } from '@/lib/workspace-store';

import styles from './document-parts.module.css';

/** The first page on paper, rendered once it comes near the screen. The title beside it names it. */
export function DocumentPreview({ doc, className }: { doc: StoredDocumentRecord; className?: string }) {
  const locale = useLocale();
  const element = useRef<HTMLDivElement>(null);
  const [isNear, setNear] = useState(false);
  const whole = useMemo(() => withWholeContent(doc), [doc]);
  const { dataUrl } = useDocumentThumbnail(whole, locale, isNear);

  useEffect(() => {
    if (isNear || !element.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: '240px' },
    );
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [isNear]);

  return (
    <div ref={element} className={cx(styles.preview, className)} aria-hidden="true">
      {dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- a data URL made in this browser
        <img src={dataUrl} alt="" draggable={false} />
      ) : doc.docType === 'cover_letter' ? (
        <Mail />
      ) : (
        <FileText />
      )}
    </div>
  );
}
