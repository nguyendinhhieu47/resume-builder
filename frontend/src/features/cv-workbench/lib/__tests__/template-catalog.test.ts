import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import { TEMPLATE_SPECS } from '../../../../lib/pdf-engine/template-specs.ts';
import {
  TEMPLATE_FEATURE_KEYS,
  TEMPLATE_ROLES,
  TEMPLATE_ROLE_KEYS,
  templateFeatures,
} from '../template-facts.ts';
import { atsFirst } from '../template-order.ts';
import { RESUME_TEMPLATES } from '../templates.ts';

const LOCALES = ['vi', 'en', 'ja', 'ko', 'zh-CN', 'zh-TW'];
const messagesDir = resolve(import.meta.dirname, '../../../../i18n/messages');
const publicDir = resolve(import.meta.dirname, '../../../../../public');
const ownTemplates = RESUME_TEMPLATES.filter((tpl) => tpl.category !== 'photo');

/** Somebody who vouches for a template, a parse rate nobody measured, or a promise about its reader. */
const UNBACKED =
  /certifi|recommended|vetted|preferred by|popular|proven|gold standard|faang|fortune 500|workday|greenhouse|taleo|\blever\b|wall street|harvard university|\d+ ?% ?(ats|parse|single|vector)|every ats|recruiter(?!s\b)|extract(or|ab|ion)|parser|optimi[sz]ed (for|by)|guarantee|\beyes?\b|f-pattern/i;

test('the catalog claims no certification, recommendation or measured parse rate', () => {
  for (const tpl of RESUME_TEMPLATES) {
    assert.doesNotMatch(JSON.stringify(Object.values(tpl)), UNBACKED, tpl.id);
  }
});

test('only a template with one column and no sidebar is said to read well in an ATS', () => {
  for (const tpl of RESUME_TEMPLATES) {
    const { columns, layoutMode, sidebarStyle } = TEMPLATE_SPECS[tpl.id];
    const isSingle = columns === 1 && layoutMode !== 'two-col' && sidebarStyle === 'none';
    assert.equal(tpl.atsSafe, isSingle, tpl.id);
    if (!isSingle) assert.doesNotMatch(JSON.stringify(tpl), /\bats\b|applicant tracking|atsFriendly/i, tpl.id);
  }
});

test('templates an ATS reads come first and the photo group last', () => {
  const rank = RESUME_TEMPLATES.map((tpl) => (tpl.category === 'photo' ? 2 : 0) + (tpl.atsSafe ? 0 : 1));
  assert.deepEqual(rank, [...rank].sort());
});

test('atsFirst keeps the catalog order inside each group', () => {
  const tpl = (id: string, atsSafe: boolean, category: 'modern' | 'photo' = 'modern') => ({ id, atsSafe, category });
  const sorted = atsFirst([
    tpl('photo-a', false, 'photo'),
    tpl('b', false),
    tpl('photo-c', true, 'photo'),
    tpl('d', true),
    tpl('e', false),
    tpl('f', true),
  ]);
  assert.deepEqual(sorted.map(({ id }) => id), ['d', 'f', 'b', 'e', 'photo-c', 'photo-a']);
});

test('every template has a preview file and the columns its PDF has', () => {
  for (const { id, imageUrl, columns } of RESUME_TEMPLATES) {
    assert.ok(existsSync(resolve(publicDir, `.${imageUrl}`)), imageUrl);
    assert.equal(columns, TEMPLATE_SPECS[id].columns, id);
  }
});

test('every template without its own translation has roles and features', () => {
  for (const { id } of ownTemplates) {
    const roles = TEMPLATE_ROLES[id] ?? [];
    assert.ok(roles.length > 0, `${id}: no roles`);
    assert.ok(roles.every((role) => TEMPLATE_ROLE_KEYS.includes(role)), id);
    const features = templateFeatures(TEMPLATE_SPECS[id]);
    assert.ok(features.length >= 2, `${id}: ${features}`);
    assert.equal(new Set(features).size, features.length, id);
  }
});

test('features say what the PDF does', () => {
  const of = (id: string) => templateFeatures(TEMPLATE_SPECS[id]);
  assert.deepEqual(of('harvard-ats-clean'), ['centredHeader', 'serif']);
  assert.deepEqual(of('terminal-noir'), ['darkPage', 'mono']);
  assert.ok(of('timeline-atlas').includes('timeline'));
  assert.ok(of('chikorita').includes('colourSidebar'));
  assert.ok(!of('corporate-clean').includes('colourSidebar'));
  assert.ok(of('compact-dense').includes('compact'));
  assert.ok(of('rhyhorn').includes('airy'));
});

test('every locale names every role and feature, and no more', () => {
  for (const locale of LOCALES) {
    const { templates } = JSON.parse(readFileSync(resolve(messagesDir, locale, 'editorial.json'), 'utf8'));
    assert.deepEqual(Object.keys(templates.roles).sort(), [...TEMPLATE_ROLE_KEYS].sort(), locale);
    assert.deepEqual(Object.keys(templates.features).sort(), [...TEMPLATE_FEATURE_KEYS].sort(), locale);
  }
});
