'use client';

import type { DocumentCollectionProps } from './document-actions';
import { DocumentCard } from './document-card';
import styles from './document-grid.module.css';

export function DocumentGrid({ docs, busyIds, onlyHereIds, ...item }: DocumentCollectionProps) {
  return (
    <ul role="list" className={styles.grid}>
      {docs.map((doc) => (
        <li key={doc.id} className={styles.cell}>
          <DocumentCard doc={doc} isBusy={busyIds.has(doc.id)} isOnlyHere={onlyHereIds.has(doc.id)} {...item} />
        </li>
      ))}
    </ul>
  );
}
