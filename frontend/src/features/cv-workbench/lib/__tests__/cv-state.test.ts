import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BLANK_CV,
  createInitialHistoryState,
  cvHistoryReducer,
} from '../cv-history-reducer.ts';
import {
  patchSectionItemById,
  prependSectionItem,
  removeSectionItemById,
  toggleSectionItemHiddenById,
} from '../cv-collection-mutators.ts';
import {
  auditBulletPoint,
  extractDomainKeywordsFromJd,
} from '../ats-evaluator.ts';
import {
  buildUniqueHeaderContacts,
  normalizeLegacyPersonalLinks,
  resolveEffectiveSectionOrder,
  resolveSectionHeading,
} from '../../../../lib/resume-presets.ts';
import { getEntrySummaries, isSameSelection } from '../editor-selection.ts';
import { resolvePdfPalette } from '../../../../lib/pdf-engine/pdf-theme.ts';

test('cvHistoryReducer tracks dirty flag, undo, redo, and markSaved cleanly', () => {
  let state = createInitialHistoryState(BLANK_CV);
  state = cvHistoryReducer(state, { __op: 'hydrate' });
  assert.equal(state.hydrated, true);
  assert.equal(state.dirty, false);

  state = cvHistoryReducer(state, (prev) => ({
    ...prev,
    title: 'Senior Growth Marketing CV',
  }));
  assert.equal(state.current.title, 'Senior Growth Marketing CV');
  assert.equal(state.past.length, 1);
  assert.equal(state.dirty, true);

  state = cvHistoryReducer(state, { __op: 'undo' });
  assert.equal(state.current.title, 'Untitled Resume');
  assert.equal(state.future.length, 1);

  state = cvHistoryReducer(state, { __op: 'redo' });
  assert.equal(state.current.title, 'Senior Growth Marketing CV');

  state = cvHistoryReducer(state, { __op: 'markSaved' });
  assert.equal(state.dirty, false);
});

test('collection mutators prepend, patch, toggle visibility, and remove immutably', () => {
  const withExp = prependSectionItem(BLANK_CV, 'experience', {
    id: 'exp-1',
    company: 'Kassa',
    position: 'Staff Engineer',
    location: 'HCMC',
    startDate: '2024-01',
    endDate: null,
    isCurrentRole: true,
    hidden: false,
    highlights: ['Built WASM PDF engine'],
  });
  assert.equal(withExp.content.experience.length, 1);
  assert.equal(BLANK_CV.content.experience.length, 0);

  const patched = patchSectionItemById(withExp, 'experience', 'exp-1', {
    position: 'Principal Engineer',
  });
  assert.equal(patched.content.experience[0]?.position, 'Principal Engineer');

  const hidden = toggleSectionItemHiddenById(patched, 'experience', 'exp-1');
  assert.equal(hidden.content.experience[0]?.hidden, true);

  const removed = removeSectionItemById(hidden, 'experience', 'exp-1');
  assert.equal(removed.content.experience.length, 0);
});

test('normalizeLegacyPersonalLinks migrates linkedin/github into profiles without duplicates', () => {
  const legacyCv = {
    ...BLANK_CV,
    content: {
      ...BLANK_CV.content,
      personalInfo: {
        ...BLANK_CV.content.personalInfo,
        email: 'minh@example.com',
        website: 'https://minh.design',
        linkedin: 'https://www.linkedin.com/in/minh-design/',
        github: 'https://github.com/minh',
      },
      profiles: [
        {
          id: 'p-1',
          network: 'LinkedIn',
          username: 'minh-design',
          url: 'https://linkedin.com/in/minh-design',
          hidden: false,
        },
      ],
    },
  };

  const migrated = normalizeLegacyPersonalLinks(legacyCv);
  assert.equal(migrated.content.personalInfo.linkedin, '');
  assert.equal(migrated.content.personalInfo.github, '');
  // LinkedIn already existed -> not duplicated; GitHub migrated -> total 2 profiles
  assert.equal(migrated.content.profiles.length, 2);

  const contacts = buildUniqueHeaderContacts(migrated.content);
  assert.deepEqual(contacts, [
    'minh@example.com',
    'https://minh.design',
    'LinkedIn: @minh-design',
    'GitHub: @minh',
  ]);
});

test('industry presets adapt section order and custom headings across industries', () => {
  const academicOrder = resolveEffectiveSectionOrder({
    paperSize: 'a4',
    fontSize: 10.5,
    lineHeight: 0.62,
    marginMm: 16,
    sidebarPosition: 'left',
    industry: 'academic',
  });
  assert.equal(academicOrder[0], 'summary');
  assert.equal(academicOrder[1], 'education');

  const businessHeadingVi = resolveSectionHeading(
    'projects',
    {
      paperSize: 'a4',
      fontSize: 10.5,
      lineHeight: 0.62,
      marginMm: 16,
      sidebarPosition: 'left',
      industry: 'business',
    },
    'Dự án',
    'vi'
  );
  assert.equal(businessHeadingVi, 'Chiến dịch & Dự án trọng điểm');

  const customOverride = resolveSectionHeading(
    'projects',
    {
      paperSize: 'a4',
      fontSize: 10.5,
      lineHeight: 0.62,
      marginMm: 16,
      sidebarPosition: 'left',
      industry: 'business',
      sectionTitles: { projects: 'Thương vụ M&A tiêu biểu' },
    },
    'Dự án',
    'vi'
  );
  assert.equal(customOverride, 'Thương vụ M&A tiêu biểu');
});

test('multi-industry ATS evaluator scores Marketing, Finance, and Healthcare bullets & JDs', () => {
  const mktBullet = auditBulletPoint(
    'Generated $2.4M qualified B2B pipeline at 4.2x ROAS across 14 omnichannel campaigns.'
  );
  assert.equal(mktBullet.score, 100);
  assert.equal(mktBullet.hasActionVerb, true);
  assert.equal(mktBullet.hasMetric, true);

  const clinicalBullet = auditBulletPoint(
    'Diagnosed and treated 1,200+ cardiology patients annually with 98% care-pathway adherence.'
  );
  assert.equal(clinicalBullet.score, 100);

  const mktJdKeywords = extractDomainKeywordsFromJd(
    'Seeking a Senior Growth Marketing Manager experienced in HubSpot, Google Ads, SEO, ROAS optimization, P&L forecasting, and B2B Stakeholder Management.'
  );
  assert.ok(mktJdKeywords.includes('hubspot'));
  assert.ok(mktJdKeywords.includes('google ads'));
  assert.ok(mktJdKeywords.includes('roas'));
  assert.ok(mktJdKeywords.includes('p&l'));
});

test('resolvePdfPalette applies custom hex override and preserves terminal-noir dark surface', () => {
  const noirCustom = resolvePdfPalette('terminal-noir', '#ef4444');
  assert.equal(noirCustom.pageBg, '#0a0f18');
  assert.equal(noirCustom.secTitleInk, '#ef4444');

  const invalidHex = resolvePdfPalette('harvard-ats-clean', 'javascript:alert(1)');
  assert.equal(invalidHex.nameInk, '#111827');
});

test('editor selection compares by kind/ids and summarises entries', () => {
  assert.equal(isSameSelection(null, null), true);
  assert.equal(isSameSelection({ kind: 'header' }, null), false);
  assert.equal(
    isSameSelection(
      { kind: 'item', sectionId: 'experience', itemId: 'a' },
      { kind: 'item', sectionId: 'experience', itemId: 'a' }
    ),
    true
  );
  assert.equal(
    isSameSelection(
      { kind: 'item', sectionId: 'experience', itemId: 'a' },
      { kind: 'section', sectionId: 'experience' }
    ),
    false
  );

  const content = {
    ...BLANK_CV.content,
    experience: [
      {
        id: '00000000-0000-4000-8000-000000000001',
        company: 'Acme',
        position: 'Analyst',
        startDate: '2022-01',
        highlights: [],
      },
    ],
    skills: [{ name: 'Excel', keywords: ['Pivot'] }, { name: 'SQL', keywords: [] }],
  } as unknown as typeof BLANK_CV.content;

  const exp = getEntrySummaries(content, 'experience');
  assert.equal(exp[0]?.title, 'Analyst');
  assert.equal(exp[0]?.subtitle, 'Acme · 2022-01');
  const skills = getEntrySummaries(content, 'skills');
  assert.deepEqual(skills.map((s) => s.id), ['skill-0', 'skill-1']);
});
