import type { CvContent, CvDetail } from '@/contracts/cv.contract';
import type { CoverLetterContent, CoverLetterDetail } from '@/contracts/cover-letter.contract';
import type { JobApplication } from '@/contracts/job-tracker.contract';
import { completeCvContent, completeDesign, completeLetterContent } from './complete-content.ts';
import type { StoredDocumentRecord } from './types';

/** Old records do not say what they are. */
export function documentTypeOf(doc: Pick<StoredDocumentRecord, 'docType' | 'content'>): StoredDocumentRecord['docType'] {
  const { docType, content } = doc;
  return docType ?? (content && typeof content === 'object' && 'sender' in content ? 'cover_letter' : 'resume');
}

/** For whoever shows a document without opening it: its content is whole, whatever was stored. */
export function withWholeContent(doc: StoredDocumentRecord): StoredDocumentRecord {
  const complete = documentTypeOf(doc) === 'cover_letter' ? completeLetterContent : completeCvContent;
  return { ...doc, designConfig: completeDesign(doc.designConfig), content: complete(doc.content) };
}

/** Every stored CV opens. What it lacks is empty here, and never filled with somebody else's. */
export function toCvDetail(doc: StoredDocumentRecord): CvDetail {
  return {
    id: doc.id,
    docType: 'resume',
    ownerUsername: doc.ownerUsername,
    title: doc.title,
    slug: doc.slug,
    templateId: doc.templateId || 'harvard-ats-clean',
    status: doc.status || 'draft',
    atsScore: doc.atsScore ?? 0,
    isPublic: doc.isPublic ?? false,
    hasSharePassword: doc.hasSharePassword ?? false,
    viewCount: doc.viewCount ?? 0,
    downloadCount: doc.downloadCount ?? 0,
    designConfig: completeDesign(doc.designConfig),
    content: completeCvContent(doc.content),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/** An empty letter, from `person` when there is one. Nothing in it is made up: it is stored as the person's own. */
export function createDefaultCoverLetterContent(person: Partial<CvContent['personalInfo']> = {}): CoverLetterContent {
  return {
    sender: {
      fullName: person.fullName || '',
      title: person.title || '',
      email: person.email || '',
      phone: person.phone || '',
      location: person.location || '',
      website: person.website || person.linkedin || '',
    },
    recipient: { name: '', title: '', company: '', address: '' },
    date: '',
    subject: '',
    greeting: '',
    paragraphs: [''],
    signOff: '',
  };
}

export function toCoverLetterDetail(doc: StoredDocumentRecord): CoverLetterDetail {
  return {
    id: doc.id,
    docType: 'cover_letter',
    linkedResumeId: doc.linkedResumeId ?? null,
    title: doc.title,
    slug: doc.slug,
    templateId: doc.templateId || 'harvard-ats-clean',
    designConfig: completeDesign(doc.designConfig),
    content: completeLetterContent(doc.content),
    isPublic: doc.isPublic ?? false,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/** Not stored any more; see `isSampleApplication`. */
export const SEED_APPLICATIONS: JobApplication[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    company: 'Linear',
    position: 'Senior Product Engineer',
    status: 'interviewing',
    salaryRange: '$185k – $220k',
    jobUrl: 'https://linear.app/careers',
    jobDescription: 'TypeScript, React, sync engines, high-craft UI performance.',
    contacts: [],
    notes: 'Completed technical screen; system design round scheduled next Tuesday.',
    appliedAt: new Date(Date.now() - 5 * 86400000).toISOString(),
    followUpAt: new Date(Date.now() + 3 * 86400000).toISOString(),
    createdAt: new Date(Date.now() - 6 * 86400000).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    company: 'Cloudflare',
    position: 'Systems Engineer (Go / Edge)',
    status: 'applied',
    salaryRange: '$175k – $210k',
    jobUrl: 'https://cloudflare.com/careers',
    jobDescription: 'Golang, distributed systems, PostgreSQL, Linux networking.',
    contacts: [],
    notes: 'Submitted tailored Harvard ATS resume + cover letter.',
    appliedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    followUpAt: null,
    createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    company: 'Vercel',
    position: 'Staff Frontend Infrastructure Engineer',
    status: 'saved',
    salaryRange: '$195k – $240k',
    jobUrl: 'https://vercel.com/careers',
    jobDescription: 'Next.js, Turbopack, TypeScript, Developer Experience.',
    contacts: [],
    notes: 'Tailor project highlights around build performance before applying.',
    appliedAt: null,
    followUpAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

/** Between when an application was made and when it was last changed. */
const age = ({ createdAt, updatedAt }: JobApplication) => Date.parse(updatedAt) - Date.parse(createdAt);

/**
 * The job tracker used to start a guest off with examples, and browsers still have them; they are
 * nobody's applications until they are moved or edited. That moves `updatedAt`, while the time between an example's two dates is always
 * the same but for the milliseconds of making it.
 */
export function isSampleApplication(item: JobApplication): boolean {
  return SEED_APPLICATIONS.some((seed) => seed.id === item.id && Math.abs(age(item) - age(seed)) < 1000);
}
