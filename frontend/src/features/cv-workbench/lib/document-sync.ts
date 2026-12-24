/**
 * @file document-sync.ts
 * @description Tells our own earlier writes from somebody else's change. A save can reach the
 * server while its answer is lost (timeout, closed tab); the server copy is then newer than the
 * one we know, although nobody else touched it.
 */

import { CvContentSchema, DesignConfigSchema, type CvDetail } from '../../../contracts/cv.contract.ts';
import { payloadFingerprint } from '../../../lib/payload-fingerprint.ts';

type Editable = Pick<CvDetail, 'title' | 'templateId' | 'designConfig' | 'content'>;

/** JSON with sorted keys: the database does not keep their order. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v
  );
}

/**
 * The server returns a CV as it was stored, and the page opens it as the contract reads it, with
 * defaults for what is missing. Both are the same CV.
 */
export function documentFingerprint(doc: Editable): string {
  const designConfig = doc.designConfig ?? {};
  return payloadFingerprint(
    canonicalJson([
      doc.title.trim(),
      doc.templateId,
      DesignConfigSchema.safeParse(designConfig).data ?? designConfig,
      CvContentSchema.safeParse(doc.content).data ?? doc.content,
    ])
  );
}

export interface WriteLog {
  sent: (fingerprint: string) => void;
  /** The server has it: older writes without an answer can no longer arrive. */
  confirmed: (fingerprint: string) => void;
  /** The CV was opened with this content of the server. */
  opened: (fingerprint: string) => void;
  /** No answer came, so it may or may not have been saved. */
  lost: (fingerprint: string) => void;
  /** The server answered that it did not save it. */
  refused: (fingerprint: string) => void;
  has: (fingerprint: string) => boolean;
  /** The last one the server is known to have taken. */
  isConfirmed: (fingerprint: string) => boolean;
  /**
   * What the server may have although its version is another than the one we know: the content
   * the edits started from (its score was saved), and writes without an answer.
   */
  pending: () => string[];
  /** Writes the last visit left without an answer. */
  restore: (fingerprints: readonly string[]) => void;
}

/** A lost write older than this many later ones cannot be what the server has. */
const MAX_OPEN_WRITES = 20;

export function createWriteLog(): WriteLog {
  const open = new Map<string, 'in-flight' | 'lost'>();
  let lastConfirmed: string | null = null;
  return {
    sent: (fp) => {
      open.delete(fp);
      open.set(fp, 'in-flight');
      if (open.size > MAX_OPEN_WRITES) open.delete([...open.keys()][0]);
    },
    confirmed: (fp) => {
      lastConfirmed = fp;
      open.delete(fp);
      for (const [key, state] of open) if (state === 'lost') open.delete(key);
    },
    opened: (fp) => void (lastConfirmed = fp),
    lost: (fp) => void open.set(fp, 'lost'),
    refused: (fp) => void open.delete(fp),
    has: (fp) => fp === lastConfirmed || open.has(fp),
    isConfirmed: (fp) => fp === lastConfirmed,
    pending: () => [...new Set([...(lastConfirmed ? [lastConfirmed] : []), ...open.keys()])],
    restore: (fps) => {
      for (const fp of fps) if (!open.has(fp)) open.set(fp, 'lost');
    },
  };
}

export function isNewerTimestamp(
  candidate: string | null | undefined,
  known: string | null | undefined
): boolean {
  const a = Date.parse(candidate ?? '');
  if (Number.isNaN(a)) return false;
  const b = Date.parse(known ?? '');
  return Number.isNaN(b) || a > b;
}

// Lives as long as the tab, across client-side navigation between pages.
const seenServerVersions = new Map<string, string>();

export function rememberServerVersion(docId: string, updatedAt: string): void {
  if (isNewerTimestamp(updatedAt, seenServerVersions.get(docId))) {
    seenServerVersions.set(docId, updatedAt);
  }
}

/** The newest `updatedAt` this tab got from the server for the document. */
export function lastSeenServerVersion(docId: string): string | null {
  return seenServerVersions.get(docId) ?? null;
}
