import type { StoredDocumentRecord } from '@/lib/workspace/types';

/** The views of the documents page: the values of `?tab=`. */
export type DocumentFilter = 'all' | 'resume' | 'cover_letter' | 'trash';

export function parseDocumentFilter(tab: string | null): DocumentFilter {
  return tab === 'resume' || tab === 'cover_letter' || tab === 'trash' ? tab : 'all';
}

export function filterDocuments(
  docs: StoredDocumentRecord[],
  filter: DocumentFilter,
  search: string,
): StoredDocumentRecord[] {
  const query = search.trim().toLowerCase();
  return docs.filter(
    (doc) =>
      (filter === 'all' || filter === 'trash' || doc.docType === filter) &&
      [doc.title, doc.slug, doc.templateId].some((text) => text.toLowerCase().includes(query)),
  );
}

export function countDocuments(docs: StoredDocumentRecord[]) {
  const letters = docs.filter((doc) => doc.docType === 'cover_letter').length;
  return { all: docs.length, resume: docs.length - letters, cover_letter: letters };
}
