import { applyDesignPatchToCv } from '../ai-proposal-applier.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import type { ElementInfo, LayoutInfo } from '@formepdf/core';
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
  normalizeLegacyPersonalLinks,
  resolveEffectiveSectionOrder,
  resolveSectionHeading,
} from '../../../../lib/resume-presets.ts';
import { getEntrySummaries, isSameSelection } from '../editor-selection.ts';
import { resolvePdfPalette, isDarkPaperTemplate } from '../../../../lib/pdf-engine/pdf-theme.ts';
import {
  ALL_TEMPLATE_SPEC_IDS,
  TEMPLATE_SPECS,
  isLightHex,
  levelToProficiency,
  mixHex,
  proficiencyToLevel,
  resolveSkillLevel,
} from '../../../../lib/pdf-engine/template-specs.ts';
import { buildContactItems } from '../../../../lib/pdf-engine/contact-items.ts';
import { RESUME_TEMPLATES } from '../templates.ts';
import {
  collectFormeSourceAndFieldMap,
  collectFormeSourceMap,
  extractPageMap,
  parseResumeFieldKey,
  parseResumeNodeKey,
  pdfFieldKeys,
  pdfNodeKeys,
  tagPdfField,
  tagPdfNode,
} from '../../../../lib/pdf-engine/page-map.ts';
import {
  applyInlineFieldValue,
  fieldTargetToSelection,
  formatInlineSkillOrInterest,
  parseInlineSkillOrInterest,
  readInlineFieldValue,
} from '../inline-field-binding.ts';
import {
  computeVerticalDropSlot,
  moveArrayItem,
  moveSectionItemInCv,
  moveSectionOrderInCv,
  reorderEntryHighlightsInCv,
  reorderSectionItemInCv,
  reorderSectionOrderInCv,
} from '../cv-reorder.ts';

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

test('markUnsaved asks for a save without touching the content or its history', () => {
  const state = createInitialHistoryState(BLANK_CV);
  const next = cvHistoryReducer(state, { __op: 'markUnsaved' });
  assert.deepEqual(next, { ...state, dirty: true });
  assert.equal(cvHistoryReducer(next, { __op: 'markUnsaved' }), next);
});

test('markSaved for an older snapshot leaves a newer edit unsaved', () => {
  let state = cvHistoryReducer(createInitialHistoryState(BLANK_CV), { __op: 'hydrate' });
  state = cvHistoryReducer(state, (prev) => ({ ...prev, title: 'first' }));
  const sent = state.current;
  state = cvHistoryReducer(state, (prev) => ({ ...prev, title: 'second' }));
  state = cvHistoryReducer(state, { __op: 'markSaved', cv: sent });
  assert.equal(state.dirty, true);
  state = cvHistoryReducer(state, { __op: 'markSaved', cv: state.current });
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

  const contacts = buildContactItems(migrated.content, {}, 'legacy').map(({ value }) => value);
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

test('page-map parses semantic keys, collects nested source locations, and extracts split boxes', () => {
  assert.deepEqual(parseResumeNodeKey(pdfNodeKeys.header()), { kind: 'header' });
  assert.deepEqual(parseResumeNodeKey(pdfNodeKeys.summary()), { kind: 'header' });
  assert.deepEqual(parseResumeNodeKey(pdfNodeKeys.section('experience')), {
    kind: 'section',
    sectionId: 'experience',
  });
  assert.deepEqual(
    parseResumeNodeKey(pdfNodeKeys.item('experience', 'a/b c')),
    {
      kind: 'item',
      sectionId: 'experience',
      itemId: 'a/b c',
    }
  );
  assert.equal(parseResumeNodeKey('section/experience/extra'), undefined);
  assert.equal(parseResumeNodeKey(''), undefined);

  const innerText = React.createElement('span', null, 'Engineer');
  const taggedItem = tagPdfNode(
    pdfNodeKeys.item('experience', 'exp-1'),
    React.createElement('div', null, innerText)
  );
  const taggedSection = tagPdfNode(
    pdfNodeKeys.section('experience'),
    React.createElement('div', null, taggedItem)
  );
  const tree = React.createElement(
    React.Fragment,
    null,
    React.createElement('div', null, 'untagged'),
    taggedSection
  );

  const sourceMap = collectFormeSourceMap(tree);
  assert.equal(sourceMap.get(taggedSection)?.file, 'ez-node:section/experience');
  assert.equal(
    sourceMap.get(taggedItem)?.file,
    'ez-node:section/experience/item/exp-1'
  );
  assert.equal(
    sourceMap.get(innerText)?.file,
    'ez-in:section/experience/item/exp-1'
  );

  const makeEl = (
    x: number,
    y: number,
    width: number,
    height: number,
    file?: string,
    children: ElementInfo[] = []
  ): ElementInfo => ({
    x,
    y,
    width,
    height,
    kind: 'Rect',
    nodeType: 'View',
    style: {} as ElementInfo['style'],
    children,
    ...(file ? { sourceLocation: { file, line: 1, column: 1 } } : {}),
  });

  // Simulates a section spanning two pages: Forme omits `ez-node:section/experience` on page 2,
  // so `extractPageMap` unions its visible items on page 2 and ignores `Number.MAX_VALUE` boxes.
  const layout: LayoutInfo = {
    pages: [
      {
        width: 595.28,
        height: 841.89,
        contentX: 40,
        contentY: 40,
        contentWidth: 515.28,
        contentHeight: 760,
        elements: [
          makeEl(40, 40, 515, 70, 'ez-node:header'),
          makeEl(40, 120, 515, 300, 'ez-node:section/experience', [
            makeEl(40, 150, 515, 80, 'ez-node:section/experience/item/exp-1'),
          ]),
          makeEl(Number.MAX_VALUE, Number.MAX_VALUE, 100, 20, 'ez-node:section/skills'),
        ],
      },
      {
        width: 595.28,
        height: 841.89,
        contentX: 40,
        contentY: 40,
        contentWidth: 515.28,
        contentHeight: 760,
        elements: [
          makeEl(40, 50, 515, 90, 'ez-node:section/experience/item/exp-2'),
          makeEl(40, 150, 515, 60, 'ez-in:section/experience/item/exp-3'),
          makeEl(40, 220, 515, 45, 'ez-node:section/experience/item/exp-4'),
          makeEl(40, 270, 515, 55, 'ez-node:section/experience/item/exp-4'),
        ],
      },
    ],
  };

  const pageMap = extractPageMap(layout);
  assert.equal(pageMap.pages.length, 2);
  assert.equal(
    pageMap.nodes.some((n) => n.kind === 'section' && n.sectionId === 'skills'),
    false
  );

  const page2Exp = pageMap.nodes.find(
    (n) => n.page === 1 && n.kind === 'section' && n.sectionId === 'experience'
  );
  assert.deepEqual(page2Exp && { x: page2Exp.x, y: page2Exp.y, width: page2Exp.width, height: page2Exp.height }, {
    x: 40,
    y: 50,
    width: 515,
    height: 275,
  });

  const splitItem = pageMap.nodes.find(
    (n) => n.page === 1 && n.kind === 'item' && n.itemId === 'exp-4'
  );
  assert.deepEqual(
    splitItem && { x: splitItem.x, y: splitItem.y, width: splitItem.width, height: splitItem.height },
    { x: 40, y: 220, width: 515, height: 105 }
  );
});

test('all templates have valid specs, palettes, dark-paper flags, and color helpers', () => {
  assert.equal(RESUME_TEMPLATES.length, 28);
  // With the ones that only CVs of before still have.
  assert.equal(ALL_TEMPLATE_SPEC_IDS.length, 46);

  const hexRe = /^#[0-9a-fA-F]{6}$/;
  for (const tpl of RESUME_TEMPLATES) {
    const spec = TEMPLATE_SPECS[tpl.id];
    assert.ok(spec, `Missing TEMPLATE_SPECS entry for ${tpl.id}`);
    assert.equal(spec.columns, tpl.columns, `Column mismatch on ${tpl.id}`);

    const defaultPal = resolvePdfPalette(tpl.id);
    assert.match(defaultPal.pageBg, hexRe);
    assert.match(defaultPal.bodyInk, hexRe);
    assert.match(defaultPal.secTitleInk, hexRe);
    assert.match(defaultPal.pillBg, hexRe);

    const customPal = resolvePdfPalette(tpl.id, '#e11d48');
    assert.equal(customPal.secTitleInk, '#e11d48');
  }

  assert.equal(isDarkPaperTemplate('terminal-noir'), true);
  assert.equal(isDarkPaperTemplate('monolith-dark'), true);
  assert.equal(isDarkPaperTemplate('harvard-ats-clean'), false);
  assert.equal(isDarkPaperTemplate('azurill'), false);
  assert.equal(isDarkPaperTemplate('swiss-grid'), false);

  assert.equal(isLightHex('#ffffff'), true);
  assert.equal(isLightHex('#09090b'), false);
  assert.match(mixHex('#e11d48', '#ffffff', 0.2), hexRe);
});

test('skill level helpers normalize levels and visual template defaults cleanly', () => {
  assert.equal(proficiencyToLevel('beginner'), 2);
  assert.equal(proficiencyToLevel('intermediate'), 3);
  assert.equal(proficiencyToLevel('advanced'), 4);
  assert.equal(proficiencyToLevel('expert'), 5);

  assert.equal(levelToProficiency(1), 'beginner');
  assert.equal(levelToProficiency(2), 'beginner');
  assert.equal(levelToProficiency(3), 'intermediate');
  assert.equal(levelToProficiency(4), 'advanced');
  assert.equal(levelToProficiency(5), 'expert');

  assert.deepEqual(resolveSkillLevel({ level: 5, proficiency: 'beginner' }), {
    level: 5,
    percent: 100,
    proficiency: 'expert',
  });
  assert.deepEqual(resolveSkillLevel({ proficiency: 'intermediate' }), {
    level: 3,
    percent: 60,
    proficiency: 'intermediate',
  });
  assert.deepEqual(resolveSkillLevel({ level: 9 }), {
    level: 5,
    percent: 100,
    proficiency: 'expert',
  });
  assert.deepEqual(resolveSkillLevel({ level: 0, proficiency: 'beginner' }), {
    level: 2,
    percent: 40,
    proficiency: 'beginner',
  });
  // Nobody chose one, so none is made up.
  assert.equal(resolveSkillLevel({}), null);
  assert.equal(resolveSkillLevel({ level: 0 }), null);

  assert.equal(TEMPLATE_SPECS['modern-split']?.skillStyle, 'bars');
  assert.equal(TEMPLATE_SPECS['chikorita']?.skillStyle, 'bars');
  assert.equal(TEMPLATE_SPECS['ribbon-creative']?.skillStyle, 'bars');
  assert.equal(TEMPLATE_SPECS['azurill']?.skillStyle, 'dots');
  assert.equal(TEMPLATE_SPECS['nordic-pastel']?.skillStyle, 'dots');
  assert.equal(TEMPLATE_SPECS['monolith-dark']?.skillStyle, 'dots');
});

test('page-map field tagging parses keys, preserves parent block context, and extracts field boxes', () => {
  assert.deepEqual(parseResumeFieldKey(pdfFieldKeys.headerField('fullName')), {
    kind: 'headerField',
    field: 'fullName',
  });
  assert.deepEqual(parseResumeFieldKey(pdfFieldKeys.sectionTitle('experience')), {
    kind: 'sectionTitle',
    sectionKey: 'experience',
  });
  assert.deepEqual(parseResumeFieldKey(pdfFieldKeys.itemField('projects', 'p/1', 'name')), {
    kind: 'itemField',
    sectionId: 'projects',
    itemId: 'p/1',
    field: 'name',
  });
  assert.deepEqual(parseResumeFieldKey(pdfFieldKeys.itemHighlight('experience', 'e1', 2)), {
    kind: 'itemHighlight',
    sectionId: 'experience',
    itemId: 'e1',
    index: 2,
  });
  assert.equal(parseResumeFieldKey('field/highlight/experience/e1/-1'), undefined);
  assert.equal(parseResumeFieldKey('unknown/key'), undefined);

  const posEl = tagPdfField(
    pdfFieldKeys.itemField('experience', 'exp-1', 'position'),
    {
      fontCategory: 'serif',
      fontSizePt: 11,
      fontWeight: 'bold',
      color: '#111827',
      bgColor: '#ffffff',
      editorKind: 'inline',
    },
    React.createElement('span', null, 'Staff Engineer')
  );
  const contactsEl = tagPdfNode(
    pdfNodeKeys.section('profiles'),
    tagPdfField(
      pdfFieldKeys.headerField('contacts'),
      {
        fontCategory: 'sans',
        fontSizePt: 8.8,
        color: '#374151',
        bgColor: '#ffffff',
        editorKind: 'popover',
        popoverKind: 'contacts',
      },
      React.createElement('span', null, 'a@b.com')
    )
  );
  const itemWrap = tagPdfNode(
    pdfNodeKeys.item('experience', 'exp-1'),
    React.createElement('div', null, posEl)
  );
  const rootTree = React.createElement(React.Fragment, null, contactsEl, itemWrap);

  const { sourceMap, fieldStyles } = collectFormeSourceAndFieldMap(rootTree);
  assert.equal(
    sourceMap.get(posEl)?.file,
    'ez-field:field/item/experience/exp-1/position|section/experience/item/exp-1|0'
  );
  assert.equal(
    sourceMap.get(contactsEl)?.file,
    'ez-field:field/header/contacts|section/profiles|1'
  );
  assert.equal(fieldStyles.get('field/item/experience/exp-1/position')?.fontCategory, 'serif');

  const makeEl = (
    x: number,
    y: number,
    width: number,
    height: number,
    file?: string,
    children: ElementInfo[] = []
  ): ElementInfo => ({
    x,
    y,
    width,
    height,
    kind: 'Rect',
    nodeType: 'View',
    style: {} as ElementInfo['style'],
    children,
    ...(file ? { sourceLocation: { file, line: 1, column: 1 } } : {}),
  });

  const layout: LayoutInfo = {
    pages: [
      {
        width: 595.28,
        height: 841.89,
        contentX: 40,
        contentY: 40,
        contentWidth: 515.28,
        contentHeight: 760,
        elements: [
          makeEl(40, 60, 300, 12, 'ez-field:field/header/contacts|section/profiles|1'),
          makeEl(
            40,
            120,
            515,
            14,
            'ez-field:field/item/experience/exp-1/position|section/experience/item/exp-1|0'
          ),
        ],
      },
    ],
  };

  const pageMap = extractPageMap(layout, fieldStyles);
  assert.equal(pageMap.fields.length, 2);
  assert.equal(pageMap.nodes.some((n) => n.kind === 'section' && n.sectionId === 'profiles'), true);
  assert.equal(
    pageMap.nodes.some((n) => n.kind === 'item' && n.sectionId === 'experience' && n.itemId === 'exp-1'),
    true
  );
  const extractedPos = pageMap.fields.find((f) => f.key === 'field/item/experience/exp-1/position');
  assert.equal(extractedPos?.style.fontCategory, 'serif');
  assert.equal(extractedPos?.width, 515);
});

test('inline-field-binding reads, writes, and maps selection across all CV sections', () => {
  assert.equal(formatInlineSkillOrInterest('Frameworks', ['Spring Boot', 'Chi']), 'Frameworks: Spring Boot, Chi');
  assert.equal(formatInlineSkillOrInterest('Databases', []), 'Databases');
  assert.deepEqual(parseInlineSkillOrInterest('Databases: PostgreSQL, Redis'), {
    name: 'Databases',
    keywords: ['PostgreSQL', 'Redis'],
  });
  assert.deepEqual(parseInlineSkillOrInterest('Architecture'), {
    name: 'Architecture',
    keywords: [],
  });

  const baseCv = {
    ...BLANK_CV,
    content: {
      ...BLANK_CV.content,
      personalInfo: {
        ...BLANK_CV.content.personalInfo,
        fullName: 'Nguyen Dinh Hieu',
        title: 'Backend Developer',
        summary: 'Distributed systems engineer.',
        objective: 'Lead backend architecture.',
      },
      experience: [
        {
          id: 'exp-1',
          company: 'FPT Software',
          position: 'Backend Developer',
          location: 'Nha Trang',
          startDate: '2025-06',
          endDate: null,
          isCurrentRole: true,
          hidden: false,
          highlights: ['Built RESTful APIs'],
        },
      ],
      education: [
        {
          id: 'edu-1',
          institution: 'HCMUT',
          degree: 'B.Sc.',
          field: 'Computer Science',
          startDate: '2020-09',
          endDate: '2024-06',
          gpa: '3.6/4.0',
          hidden: false,
          highlights: ['Dean list'],
        },
      ],
      skills: [
        { name: 'Databases', category: 'General', keywords: [], hidden: false },
      ],
      projects: [
        {
          id: 'prj-1',
          name: 'EzCV',
          description: 'ATS Resume Builder',
          url: 'https://ezcv.dev',
          technologies: ['Next.js', 'Golang'],
          highlights: ['100% client WASM PDF'],
          hidden: false,
        },
      ],
      certifications: [
        { id: 'c-1', title: 'AWS SAA', issuer: 'Amazon', date: '2025', description: 'Score 890', hidden: false },
      ],
      awards: [
        { id: 'a-1', title: 'Hackathon 1st', awarder: 'FPT', date: '2024', url: 'https://fpt.vn', description: 'Top 1', hidden: false },
      ],
      volunteer: [
        {
          id: 'v-1',
          organization: 'OSS Vietnam',
          position: 'Mentor',
          location: 'Remote',
          startDate: '2024-01',
          endDate: null,
          isCurrentRole: true,
          highlights: ['Mentored 10 devs'],
          hidden: false,
        },
      ],
      interests: [
        { id: 'i-1', name: 'Systems', keywords: ['Compilers'], hidden: false },
      ],
      references: [
        { id: 'r-1', name: 'Dr. Tran', position: 'Lead', company: 'TechCo', description: 'Strong engineer', hidden: false },
      ],
    },
  };

  // Header & section title
  let next = applyInlineFieldValue(baseCv, { kind: 'headerField', field: 'fullName' }, 'Hieu Nguyen');
  assert.equal(next.content.personalInfo.fullName, 'Hieu Nguyen');
  assert.equal(readInlineFieldValue(next, { kind: 'headerField', field: 'fullName' }), 'Hieu Nguyen');

  const second = { kind: 'itemField', sectionId: 'projects', itemId: 'prj-1', field: 'sourceUrl' } as const;
  assert.equal(readInlineFieldValue(next, second), '');
  next = applyInlineFieldValue(next, second, 'github.com/an/ezcv');
  assert.deepEqual([readInlineFieldValue(next, second), next.content.projects[0].url], ['github.com/an/ezcv', 'https://ezcv.dev']);

  next = applyInlineFieldValue(next, { kind: 'sectionTitle', sectionKey: 'projects' }, 'Selected Projects');
  assert.equal(next.designConfig?.sectionTitles?.projects, 'Selected Projects');
  assert.equal(
    readInlineFieldValue(next, { kind: 'sectionTitle', sectionKey: 'projects' }, { projects: 'Projects' }),
    'Selected Projects'
  );

  // Experience & highlight
  next = applyInlineFieldValue(
    next,
    { kind: 'itemField', sectionId: 'experience', itemId: 'exp-1', field: 'position' },
    'Senior Backend Engineer'
  );
  next = applyInlineFieldValue(
    next,
    { kind: 'itemHighlight', sectionId: 'experience', itemId: 'exp-1', index: 0 },
    'Engineered Kafka pipelines'
  );
  assert.equal(next.content.experience[0]?.position, 'Senior Backend Engineer');
  assert.equal(next.content.experience[0]?.highlights[0], 'Engineered Kafka pipelines');

  // Skill inline without UUID (fallback skill-0)
  assert.equal(
    readInlineFieldValue(next, { kind: 'itemField', sectionId: 'skills', itemId: 'skill-0', field: 'inline' }),
    'Databases'
  );
  next = applyInlineFieldValue(
    next,
    { kind: 'itemField', sectionId: 'skills', itemId: 'skill-0', field: 'inline' },
    'Databases: PostgreSQL, Redis'
  );
  assert.equal(next.content.skills[0]?.name, 'Databases');
  assert.deepEqual(next.content.skills[0]?.keywords, ['PostgreSQL', 'Redis']);

  // Projects technologies & highlight
  next = applyInlineFieldValue(
    next,
    { kind: 'itemField', sectionId: 'projects', itemId: 'prj-1', field: 'technologies' },
    'Golang, Kafka, Next.js'
  );
  assert.deepEqual(next.content.projects[0]?.technologies, ['Golang', 'Kafka', 'Next.js']);

  // Education, Certifications, Awards, Volunteer, Interests, References
  next = applyInlineFieldValue(
    next,
    { kind: 'itemField', sectionId: 'education', itemId: 'edu-1', field: 'gpa' },
    '3.85/4.0'
  );
  next = applyInlineFieldValue(
    next,
    { kind: 'itemField', sectionId: 'certifications', itemId: 'c-1', field: 'issuer' },
    'AWS'
  );
  next = applyInlineFieldValue(
    next,
    { kind: 'itemField', sectionId: 'awards', itemId: 'a-1', field: 'awarder' },
    'FPT Corp'
  );
  next = applyInlineFieldValue(
    next,
    { kind: 'itemField', sectionId: 'volunteer', itemId: 'v-1', field: 'organization' },
    'GDG Vietnam'
  );
  next = applyInlineFieldValue(
    next,
    { kind: 'itemField', sectionId: 'interests', itemId: 'i-1', field: 'inline' },
    'Systems: Compilers, Rust'
  );
  next = applyInlineFieldValue(
    next,
    { kind: 'itemField', sectionId: 'references', itemId: 'r-1', field: 'name' },
    'Dr. Tran Minh'
  );
  assert.equal(next.content.education[0]?.gpa, '3.85/4.0');
  assert.equal(next.content.certifications?.[0]?.issuer, 'AWS');
  assert.equal(next.content.awards?.[0]?.awarder, 'FPT Corp');
  assert.equal(next.content.volunteer?.[0]?.organization, 'GDG Vietnam');
  assert.deepEqual(next.content.interests?.[0]?.keywords, ['Compilers', 'Rust']);
  assert.equal(next.content.references?.[0]?.name, 'Dr. Tran Minh');

  assert.deepEqual(fieldTargetToSelection({ kind: 'headerField', field: 'contacts' }), {
    kind: 'section',
    sectionId: 'profiles',
  });
  assert.deepEqual(fieldTargetToSelection({ kind: 'headerField', field: 'fullName' }), {
    kind: 'header',
  });
  assert.deepEqual(
    fieldTargetToSelection({ kind: 'itemHighlight', sectionId: 'projects', itemId: 'prj-1', index: 0 }),
    { kind: 'item', sectionId: 'projects', itemId: 'prj-1' }
  );
});

test('cvHistoryReducer coalesces rapid typing on the same key and splits across keys or gaps', () => {
  let state = createInitialHistoryState(BLANK_CV);
  state = cvHistoryReducer(state, { __op: 'hydrate' });

  state = cvHistoryReducer(state, {
    __op: 'coalesce',
    key: 'field/header/fullName',
    now: 1000,
    updater: (prev) => ({
      ...prev,
      content: { ...prev.content, personalInfo: { ...prev.content.personalInfo, fullName: 'H' } },
    }),
  });
  state = cvHistoryReducer(state, {
    __op: 'coalesce',
    key: 'field/header/fullName',
    now: 1200,
    updater: (prev) => ({
      ...prev,
      content: { ...prev.content, personalInfo: { ...prev.content.personalInfo, fullName: 'Hi' } },
    }),
  });
  state = cvHistoryReducer(state, {
    __op: 'coalesce',
    key: 'field/header/fullName',
    now: 1400,
    updater: (prev) => ({
      ...prev,
      content: { ...prev.content, personalInfo: { ...prev.content.personalInfo, fullName: 'Hieu' } },
    }),
  });
  assert.equal(state.current.content.personalInfo.fullName, 'Hieu');
  assert.equal(state.past.length, 1);

  // Gap > 700ms creates a new undo step
  state = cvHistoryReducer(state, {
    __op: 'coalesce',
    key: 'field/header/fullName',
    now: 2500,
    updater: (prev) => ({
      ...prev,
      content: { ...prev.content, personalInfo: { ...prev.content.personalInfo, fullName: 'Hieu Nguyen' } },
    }),
  });
  assert.equal(state.past.length, 2);

  // Different key creates a new undo step
  state = cvHistoryReducer(state, {
    __op: 'coalesce',
    key: 'field/header/title',
    now: 2600,
    updater: (prev) => ({
      ...prev,
      content: { ...prev.content, personalInfo: { ...prev.content.personalInfo, title: 'Engineer' } },
    }),
  });
  assert.equal(state.past.length, 3);

  state = cvHistoryReducer(state, { __op: 'undo' });
  assert.equal(state.current.content.personalInfo.title, '');
  assert.equal(state.current.content.personalInfo.fullName, 'Hieu Nguyen');
});

test('moveArrayItem moves elements immutably and returns same reference on no-op or invalid bounds', () => {
  const arr = ['a', 'b', 'c', 'd'];
  assert.deepEqual(moveArrayItem(arr, 3, 0), ['d', 'a', 'b', 'c']);
  assert.deepEqual(moveArrayItem(arr, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(arr, ['a', 'b', 'c', 'd']);
  assert.equal(moveArrayItem(arr, 1, 1), arr);
  assert.equal(moveArrayItem(arr, -1, 2), arr);
  assert.equal(moveArrayItem(arr, 1, 9), arr);
});

test('a change of one setting leaves the size and margins of a CV that stores none', () => {
  // As an agent writes it. This template has 9.5 pt and 12 mm of its own.
  const cv = { ...BLANK_CV, templateId: 'compact-dense', designConfig: {} as never };
  const changed = {
    order: reorderSectionOrderInCv(cv, 'projects', 0),
    title: applyInlineFieldValue(cv, { kind: 'sectionTitle', sectionKey: 'projects' }, 'Work'),
    ai: applyDesignPatchToCv(cv, { designConfig: { primaryColor: '#111111' } }),
  };
  for (const [name, { designConfig }] of Object.entries(changed)) {
    assert.deepEqual([designConfig?.fontSize, designConfig?.marginMm], [9.5, 12], name);
  }
});

test('moveSectionOrderInCv and reorderSectionOrderInCv preserve non-visible slots like summary and other 2-col sections', () => {
  const bodyOrder = resolveEffectiveSectionOrder(BLANK_CV.designConfig).filter(
    (k) => k !== 'summary'
  );
  const firstBody = bodyOrder[0];

  // Moving first visible body section up is a no-op (must NOT swap invisibly with summary)
  const noOpUp = moveSectionOrderInCv(BLANK_CV, firstBody, 'up', bodyOrder);
  assert.equal(noOpUp, BLANK_CV);

  // Reordering projects to top of body keeps summary at index 0
  const projectsToTop = reorderSectionOrderInCv(BLANK_CV, 'projects', 0, bodyOrder);
  const nextOrder = resolveEffectiveSectionOrder(projectsToTop.designConfig);
  assert.equal(nextOrder[0], 'summary');
  assert.equal(nextOrder[1], 'projects');

  // 2-column subset reorder isolates sidebar sections from main-column sections
  const sidebarSubset = ['skills', 'languages', 'certifications'] as const;
  const movedSidebar = reorderSectionOrderInCv(
    projectsToTop,
    'certifications',
    0,
    sidebarSubset
  );
  const afterSidebarOrder = resolveEffectiveSectionOrder(movedSidebar.designConfig);
  assert.equal(afterSidebarOrder[0], 'summary');
  assert.equal(afterSidebarOrder[1], 'projects');
  assert.ok(
    afterSidebarOrder.indexOf('certifications') < afterSidebarOrder.indexOf('skills')
  );
});

test('moveSectionItemInCv and reorderSectionItemInCv handle projects, hidden items, and skills fallback IDs', () => {
  const cvWithProjects = {
    ...BLANK_CV,
    content: {
      ...BLANK_CV.content,
      projects: [
        { id: 'p1', name: 'Alpha', description: '', technologies: [], highlights: [], hidden: false },
        { id: 'p2', name: 'Beta (hidden)', description: '', technologies: [], highlights: [], hidden: true },
        { id: 'p3', name: 'Gamma', description: '', technologies: [], highlights: [], hidden: false },
        { id: 'p4', name: 'Delta', description: '', technologies: [], highlights: [], hidden: false },
      ],
      skills: [
        { name: 'Frontend', category: 'Tech', keywords: ['React'], hidden: false },
        { id: 'sk-2', name: 'Backend', category: 'Tech', keywords: ['Go'], hidden: false },
      ],
    },
  };

  // Editor full-list reorder: move p4 to index 0 (top priority)
  const p4Top = reorderSectionItemInCv(cvWithProjects, 'projects', 'p4', 0);
  assert.deepEqual(
    p4Top.content.projects.map((p) => p.id),
    ['p4', 'p1', 'p2', 'p3']
  );

  // PDF visibleOnly move down on p1 skips hidden p2 and swaps past p3
  const p1DownVisible = moveSectionItemInCv(cvWithProjects, 'projects', 'p1', 'down', {
    visibleOnly: true,
  });
  assert.deepEqual(
    p1DownVisible.content.projects.map((p) => p.id),
    ['p2', 'p3', 'p1', 'p4']
  );

  // Skills fallback ID ('skill-0') works cleanly
  const movedSkill = moveSectionItemInCv(cvWithProjects, 'skills', 'skill-0', 'down');
  assert.deepEqual(
    movedSkill.content.skills.map((s) => s.name),
    ['Backend', 'Frontend']
  );
});

test('reorderEntryHighlightsInCv reorders bullets across highlight sections and supports undo/redo', () => {
  const cvWithBullets = {
    ...BLANK_CV,
    content: {
      ...BLANK_CV.content,
      projects: [
        {
          id: 'proj-1',
          name: 'Distributed KV',
          description: '',
          technologies: [],
          highlights: ['Bullet A', 'Bullet B', 'Bullet C'],
          hidden: false,
        },
      ],
    },
  };

  let state = createInitialHistoryState(cvWithBullets);
  state = cvHistoryReducer(state, { __op: 'hydrate' });

  state = cvHistoryReducer(state, (prev) =>
    reorderEntryHighlightsInCv(prev, 'projects', 'proj-1', 2, 0)
  );
  assert.deepEqual(state.current.content.projects[0]?.highlights, [
    'Bullet C',
    'Bullet A',
    'Bullet B',
  ]);
  assert.equal(state.past.length, 1);

  // No-op highlight reorder returns exact same reference and adds no history entry
  const noOp = reorderEntryHighlightsInCv(state.current, 'projects', 'proj-1', 1, 1);
  assert.equal(noOp, state.current);

  state = cvHistoryReducer(state, { __op: 'undo' });
  assert.deepEqual(state.current.content.projects[0]?.highlights, [
    'Bullet A',
    'Bullet B',
    'Bullet C',
  ]);

  state = cvHistoryReducer(state, { __op: 'redo' });
  assert.deepEqual(state.current.content.projects[0]?.highlights, [
    'Bullet C',
    'Bullet A',
    'Bullet B',
  ]);
});

test('computeVerticalDropSlot calculates exact insertion index and indicator Y across boxes', () => {
  assert.deepEqual(computeVerticalDropSlot(42, []), { insertIndex: 0, indicatorY: 42 });

  const boxes = [
    { top: 100, bottom: 140 },
    { top: 150, bottom: 190 },
    { top: 200, bottom: 260 },
  ];

  // Above first midpoint (120) -> slot 0, top of box 0
  assert.deepEqual(computeVerticalDropSlot(110, boxes), { insertIndex: 0, indicatorY: 100 });
  // Between box 0 midpoint (120) and box 1 midpoint (170) -> slot 1, gap midpoint (145)
  assert.deepEqual(computeVerticalDropSlot(148, boxes), { insertIndex: 1, indicatorY: 145 });
  // Between box 1 midpoint (170) and box 2 midpoint (230) -> slot 2, gap midpoint (195)
  assert.deepEqual(computeVerticalDropSlot(205, boxes), { insertIndex: 2, indicatorY: 195 });
  // Below last midpoint (230) -> slot 3, bottom of last box
  assert.deepEqual(computeVerticalDropSlot(245, boxes), { insertIndex: 3, indicatorY: 260 });
});



