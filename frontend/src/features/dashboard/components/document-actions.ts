import type { StoredDocumentRecord } from '@/lib/workspace-store';

/** What the cards and rows of the dashboard can ask for. */
export interface DocumentActions {
  /** In public links of documents that carry no owner. */
  username: string;
  onShare: (doc: StoredDocumentRecord) => void;
  onRename: (doc: StoredDocumentRecord) => void;
  onDuplicate: (id: string) => void;
  onTrash: (id: string) => void;
  onRestore: (id: string) => void;
}

export interface DocumentItemProps {
  doc: StoredDocumentRecord;
  /** What "2 hours ago" counts from. */
  now: Date;
  /** A document in the trash can only be restored. */
  isTrash: boolean;
  /** A change of it is on its way: until it is through, no other can start. */
  isBusy: boolean;
  /** The server does not have it. */
  isOnlyHere: boolean;
  actions: DocumentActions;
}

export interface DocumentCollectionProps extends Omit<DocumentItemProps, 'doc' | 'isBusy' | 'isOnlyHere'> {
  docs: StoredDocumentRecord[];
  busyIds: ReadonlySet<string>;
  onlyHereIds: ReadonlySet<string>;
}
