'use client';

import Link from 'next/link';

import type { StoredDocumentRecord } from '@/lib/workspace-store';

import { editorHref } from '../lib/document-links';
import { warmDocument } from '../lib/warm-document';
import styles from './document-parts.module.css';

interface DocumentTitleProps {
  id: string;
  doc: StoredDocumentRecord;
  /** Without a link, as in the trash. */
  isStatic: boolean;
}

/** The heading of a card or row. Its link covers the whole card, which must be positioned. */
export function DocumentTitle({ id, doc, isStatic }: DocumentTitleProps) {
  return (
    <h2 id={id} className={styles.title} title={doc.title}>
      {isStatic ? (
        doc.title
      ) : (
        <Link
          href={editorHref(doc)}
          className={styles.link}
          onMouseEnter={() => warmDocument(doc)}
          onFocus={() => warmDocument(doc)}
        >
          {doc.title}
        </Link>
      )}
    </h2>
  );
}
