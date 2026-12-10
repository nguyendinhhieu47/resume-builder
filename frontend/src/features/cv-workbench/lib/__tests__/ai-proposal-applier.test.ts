import assert from 'node:assert/strict';
import test from 'node:test';
import type { CvDetail } from '@/contracts/cv.contract';
import {
  applyContentPatchToCv,
  applyDesignPatchToCv,
  formatDiffPreview,
} from '../ai-proposal-applier.ts';

const baseCv: CvDetail = {
  id: 'cv-1',
  title: 'Software Engineer CV',
  slug: 'software-engineer-cv',
  templateId: 'harvard-ats-clean',
  status: 'draft',
  atsScore: 78,
  designConfig: {
    paperSize: 'a4',
    fontSize: 10.5,
    lineHeight: 0.62,
    marginMm: 16,
  },
  content: {
    personalInfo: {
      fullName: 'Alex Nguyen',
      title: 'Backend Engineer',
      email: 'alex@example.com',
      phone: '',
      location: 'Hanoi',
      website: '',
      linkedin: '',
      github: '',
      summary: 'Old summary',
      objective: '',
    },
    profiles: [],
    experience: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        company: 'Acme',
        position: 'Engineer',
        location: 'Remote',
        startDate: '2022-01',
        endDate: 'Present',
        isCurrentRole: true,
        highlights: ['Built REST APIs'],
        hidden: false,
      },
    ],
    education: [],
    skills: [{ name: 'Backend', category: 'Backend', keywords: ['Go'], hidden: false }],
    projects: [],
    languages: [],
    awards: [],
    certifications: [],
    interests: [],
    volunteer: [],
    references: [],
  },
  isPublic: false,
  viewCount: 0,
  downloadCount: 0,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

test('applyContentPatchToCv deep-merges personalInfo without wiping untouched sections', () => {
  const next = applyContentPatchToCv(baseCv, {
    personalInfo: {
      summary: 'Senior Go engineer scaling distributed systems.',
    },
  });

  assert.equal(next.content.personalInfo.fullName, 'Alex Nguyen');
  assert.equal(next.content.personalInfo.email, 'alex@example.com');
  assert.equal(next.content.personalInfo.summary, 'Senior Go engineer scaling distributed systems.');
  assert.equal(next.content.experience.length, 1);
  assert.equal(next.content.skills[0]?.name, 'Backend');
});

test('applyDesignPatchToCv merges templateId and designConfig cleanly', () => {
  const next = applyDesignPatchToCv(baseCv, {
    templateId: 'compact-dense',
    designConfig: { fontSize: 9.5, marginMm: 12 },
  });

  assert.equal(next.templateId, 'compact-dense');
  assert.equal(next.designConfig?.paperSize, 'a4');
  assert.equal(next.designConfig?.fontSize, 9.5);
  assert.equal(next.designConfig?.marginMm, 12);
});

test('formatDiffPreview truncates long JSON payloads safely', () => {
  const longText = 'x'.repeat(600);
  const { beforeText, afterText } = formatDiffPreview('short', { summary: longText });
  assert.equal(beforeText, 'short');
  assert.ok(afterText.length <= 430);
  assert.ok(afterText.endsWith('…'));
});
