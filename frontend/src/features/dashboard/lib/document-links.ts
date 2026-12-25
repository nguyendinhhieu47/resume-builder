import type { StoredDocumentRecord } from '@/lib/workspace/types';

type Doc = Pick<StoredDocumentRecord, 'id' | 'docType'>;

/**
 * `checkScore` opens the résumé on its check. The builder stores the score it shows there, so the
 * document has one here from then on.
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
