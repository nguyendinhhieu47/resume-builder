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
  buildUniqueHeaderContacts,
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
import { RESUME_TEMPLATES } from '../templates.ts';
import {
  collectFormeSourceMap,
  extractPageMap,
  parseResumeNodeKey,
  pdfNodeKeys,
  tagPdfNode,
} from '../../../../lib/pdf-engine/page-map.ts';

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

test('all 32 templates have valid specs, palettes, dark-paper flags, and color helpers', () => {
  assert.equal(RESUME_TEMPLATES.length, 32);
  assert.equal(ALL_TEMPLATE_SPEC_IDS.length, 32);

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
  assert.equal(proficiencyToLevel(undefined), 4);

  assert.equal(levelToProficiency(1), 'beginner');
  assert.equal(levelToProficiency(2), 'beginner');
  assert.equal(levelToProficiency(3), 'intermediate');
  assert.equal(levelToProficiency(4), 'advanced');
  assert.equal(levelToProficiency(5), 'expert');

  assert.deepEqual(resolveSkillLevel({ level: 5, proficiency: 'beginner' }), {
    level: 5,
    percent: 100,
    label: 'Expert',
  });
  assert.deepEqual(resolveSkillLevel({ proficiency: 'intermediate' }), {
    level: 3,
    percent: 60,
    label: 'Intermediate',
  });
  assert.deepEqual(resolveSkillLevel({ level: 9 }), {
    level: 5,
    percent: 100,
    label: 'Expert',
  });
  assert.deepEqual(resolveSkillLevel({ level: 0, proficiency: 'beginner' }), {
    level: 2,
    percent: 40,
    label: 'Beginner',
  });
  assert.deepEqual(resolveSkillLevel({}), {
    level: 4,
    percent: 80,
    label: 'Advanced',
  });

  assert.equal(TEMPLATE_SPECS['modern-split']?.skillStyle, 'bars');
  assert.equal(TEMPLATE_SPECS['chikorita']?.skillStyle, 'bars');
  assert.equal(TEMPLATE_SPECS['ribbon-creative']?.skillStyle, 'bars');
  assert.equal(TEMPLATE_SPECS['azurill']?.skillStyle, 'dots');
  assert.equal(TEMPLATE_SPECS['nordic-pastel']?.skillStyle, 'dots');
  assert.equal(TEMPLATE_SPECS['monolith-dark']?.skillStyle, 'dots');
});


