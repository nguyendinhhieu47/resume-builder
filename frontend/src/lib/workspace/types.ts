import type { CvContent, DesignConfig } from '@/contracts/cv.contract';
import type { CoverLetterContent } from '@/contracts/cover-letter.contract';

/** What a document is created from on the server. */
export interface NewDocumentBody {
  docType: 'resume' | 'cover_letter';
  linkedResumeId: string | null;
  title: string;
  slug: string;
  templateId: string;
  designConfig: DesignConfig | Record<string, never>;
  content: CvContent | CoverLetterContent;
}

export type StoredDocumentRecord = {
  id: string;
  /** Only on the server's own records: the account or guest they belong to. */
  userId?: string;
  docType: 'resume' | 'cover_letter';
  ownerUsername?: string;
  linkedResumeId?: string | null;
  title: string;
  slug: string;
  templateId: string;
  status: 'draft' | 'published' | 'archived';
  atsScore: number | null;
  designConfig?: DesignConfig;
  content: CvContent | CoverLetterContent;
  isPublic: boolean;
  hasSharePassword: boolean;
  viewCount: number;
  downloadCount: number;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  /**
   * Only on records in this browser that hold a change the server does not have; `updatedAt` is
   * then a local time. `serverUpdatedAt` is the last one the server gave, null if it never did.
   */
  localEdit?: {
    serverUpdatedAt: string | null;
    /**
     * Only on a document the server does not have yet: the key it is created with, and what was
     * sent under that key without an answer. The same two again give the same document.
     */
    create?: { key: string; body?: NewDocumentBody };
    /** Of a CV: fingerprints of what was sent without an answer, or is what the edit started from. */
    pendingWrites?: string[];
  };
};

/** The database holds 200 characters, and a copy or an address made from it is a little longer. */
export const TITLE_MAX = 190;

/** How a CV without a design is stored. A change that names none leaves the stored one as it is. */
export const NO_DESIGN = {} as DesignConfig;

/** A change of a document, as it is sent. */
export type WorkspaceDocumentPatch = Partial<{
  title: string;
  slug: string;
  templateId: string;
  status: 'draft' | 'published' | 'archived';
  atsScore: number | null;
  designConfig: DesignConfig;
  content: CvContent | CoverLetterContent;
  isPublic: boolean;
  sharePassword: string;
  /** The server version the change is based on; null: compare, but no version is known. */
  expectedUpdatedAt: string | null;
}>;

/** List-view projection returned by `GET /documents?view=summary` (no CV content or design). */
export type StoredDocumentSummary = Omit<StoredDocumentRecord, 'content' | 'designConfig'>;

export interface ClientUserCookie {
  id: string;
  username?: string;
  name: string;
  email: string;
  isAnonymous?: boolean;
  rememberMe?: boolean;
}

export function makeSlug(title: string): string {
  const base =
    title
      .replace(/[đĐ]/g, 'd')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'document';
  const suffix = Math.random().toString(16).slice(2, 6);
  return `${base}-${suffix}`;
}

export function readClientUserCookie(): ClientUserCookie | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.split('; ').find((row) => row.startsWith('ezcv_user='));
  if (!match) return null;
  try {
    return JSON.parse(decodeURIComponent(match.split('=').slice(1).join('='))) as ClientUserCookie;
  } catch {
    return null;
  }
}

export function hasActiveClientSession(): boolean {
  return readClientUserCookie() !== null;
}

export function isGuestSession(): boolean {
  const user = readClientUserCookie();
  return user !== null && Boolean(user.isAnonymous);
}

export function hasRegisteredSession(): boolean {
  const user = readClientUserCookie();
  return user !== null && !user.isAnonymous;
}

export function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeLocalJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore browser storage quota errors
  }
}
