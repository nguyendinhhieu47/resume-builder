import type { CvDetail } from '@/contracts/cv.contract';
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

export function createDefaultCoverLetterContent(seedCv?: CvDetail): CoverLetterContent {
  const pi = seedCv?.content?.personalInfo;
  return {
    sender: {
      fullName: pi?.fullName || 'Alex Mercer',
      title: pi?.title || 'Senior Software Engineer',
      email: pi?.email || 'alex.mercer@example.com',
      phone: pi?.phone || '+1 (555) 019-2834',
      location: pi?.location || 'San Francisco, CA',
      website: pi?.website || pi?.linkedin || '',
    },
    recipient: {
      name: 'Hiring Manager',
      title: 'Engineering Leadership',
      company: 'Acme Technologies',
      address: 'San Francisco, CA',
    },
    date: new Date().toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
    subject: 'Application for Senior Software Engineer',
    greeting: 'Dear Hiring Manager,',
    paragraphs: [
      'I am writing to express my strong interest in joining Acme Technologies as a Senior Software Engineer. Over the past several years, I have architected and scaled distributed backend services, high-throughput APIs, and modern web applications with strict reliability targets.',
      'In my recent role, I spearheaded core platform optimizations that reduced P95 API latency by 42% while mentoring cross-functional engineers and enforcing automated CI/CD quality gates. My hands-on experience with Go, TypeScript, Next.js, and PostgreSQL aligns closely with your technical stack.',
      'I would welcome the opportunity to discuss how my background in scalable systems design and product-focused execution can contribute to your upcoming engineering initiatives. Thank you for your time and consideration.',
    ],
    signOff: 'Sincerely,',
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
 * The job tracker starts a guest off with examples; they are nobody's applications until they are
 * moved or edited. That moves `updatedAt`, while the time between an example's two dates is always
 * the same but for the milliseconds of making it.
 */
export function isSampleApplication(item: JobApplication): boolean {
  return SEED_APPLICATIONS.some((seed) => seed.id === item.id && Math.abs(age(item) - age(seed)) < 1000);
}
