import type { StoredDocumentRecord } from '../../../../lib/workspace/types.ts';

const TIME = '2026-12-20T08:00:00.000Z';

export function makeDoc(id: string, extra: Partial<StoredDocumentRecord> = {}): StoredDocumentRecord {
  return {
    id,
    docType: 'resume',
    title: id,
    slug: id,
    templateId: 'harvard-ats-clean',
    status: 'draft',
    atsScore: null,
    content: {} as StoredDocumentRecord['content'],
    isPublic: false,
    hasSharePassword: false,
    viewCount: 0,
    downloadCount: 0,
    createdAt: TIME,
    updatedAt: TIME,
    ...extra,
  };
}

export const makeLetter = (id: string, extra: Partial<StoredDocumentRecord> = {}) =>
  makeDoc(id, { docType: 'cover_letter', ...extra });
