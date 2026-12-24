import type { StoredDocumentRecord } from '@/lib/workspace/types';

type Doc = Pick<StoredDocumentRecord, 'id' | 'docType'>;

/**
 * `checkScore` opens the résumé on its ATS check. That shows a score but does not store it: the
 * document stays unscored here until the builder saves one.
 */
export function editorHref({ id, docType }: Doc, { checkScore = false } = {}): string {
  const query = `id=${encodeURIComponent(id)}`;
  if (docType === 'cover_letter') return `/cover-letter-builder?${query}`;
  return `/cv-builder?${query}${checkScore ? '&tab=ats' : ''}`;
}

export function publicPath(
  { ownerUsername, slug }: Pick<StoredDocumentRecord, 'ownerUsername' | 'slug'>,
  username: string,
): string {
  return `/r/${ownerUsername || username}/${slug}`;
}
