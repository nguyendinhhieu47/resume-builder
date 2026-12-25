import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CvContentSchema, DesignConfigSchema } from '../../../contracts/cv.contract.ts';
import { RESUME_TEMPLATES } from '../../../features/cv-workbench/lib/templates.ts';
import { PHOTO_TEMPLATE_IDS, type PhotoTemplateId } from '../../pdf-engine/template-specs-photo.ts';
import {
  SAMPLE_ROLES,
  ROLE_TEMPLATE,
  TEMPLATE_PREVIEW_ROLE,
  createRoleSampleCv,
  sampleAvatarUrl,
} from '../index.ts';

const PUBLIC_DIR = fileURLToPath(new URL('../../../../public', import.meta.url));

test('there are exactly the 8 sample roles from the spec', () => {
  assert.deepEqual([...SAMPLE_ROLES], [
    'sales',
    'marketing-content',
    'accounting',
    'hr',
    'it-helpdesk',
    'customer-service',
    'design',
    'fresh-graduate',
  ]);
});

for (const role of SAMPLE_ROLES) {
  test(`sample "${role}" is a valid Vietnamese CV with objective, birth date and gender`, () => {
    const cv = createRoleSampleCv(role);
    const content = CvContentSchema.parse(cv.content);
    DesignConfigSchema.parse(cv.designConfig);
    assert.equal(cv.designConfig.documentLanguage, 'vi');
    assert.equal(cv.templateId, ROLE_TEMPLATE[role]);
    assert.ok(cv.title.trim().length > 0);
    assert.ok(content.personalInfo.fullName.trim());
    assert.ok(content.personalInfo.objective?.trim(), 'objective');
    assert.ok(content.personalInfo.dateOfBirth?.trim(), 'birth date');
    assert.ok(content.personalInfo.gender, 'gender');
    assert.ok(content.personalInfo.location?.trim(), 'address');
    assert.equal(content.personalInfo.avatar ?? '', '');
    assert.ok(content.experience.length >= 2, 'two experience entries');
    assert.ok(content.education.length >= 1, 'education');
    assert.ok(content.skills.length >= 5 && content.skills.length <= 7, 'five to seven skills');
    assert.ok(content.skills.every((s) => typeof s.level === 'number'), 'skills have levels');
    assert.doesNotMatch(JSON.stringify(cv), /topcv/i);
  });

  test(`sample "${role}" has a portrait PNG of at most 40 KB`, () => {
    const file = `${PUBLIC_DIR}${sampleAvatarUrl(role)}`;
    assert.ok(existsSync(file), file);
    assert.ok(statSync(file).size <= 40 * 1024, `${file} is ${statSync(file).size} bytes`);
  });
}

test('every sample gets fresh entry ids', () => {
  const a = createRoleSampleCv('sales').content.experience[0].id;
  const b = createRoleSampleCv('sales').content.experience[0].id;
  assert.notEqual(a, b);
});

test('fresh graduate puts education before experience', () => {
  const order = createRoleSampleCv('fresh-graduate').designConfig.sectionOrder ?? [];
  assert.deepEqual(order, [
    'summary', 'education', 'volunteer', 'experience', 'awards', 'skills',
    'languages', 'certifications', 'projects', 'interests', 'references',
  ]);
});

test('role templates and preview roles point at photo templates and cover them all', () => {
  const ids = new Set<string>(PHOTO_TEMPLATE_IDS);
  for (const role of SAMPLE_ROLES) assert.ok(ids.has(ROLE_TEMPLATE[role]), role);
  assert.deepEqual(Object.keys(TEMPLATE_PREVIEW_ROLE).sort(), [...PHOTO_TEMPLATE_IDS].sort());
  for (const role of Object.values(TEMPLATE_PREVIEW_ROLE)) {
    assert.ok((SAMPLE_ROLES as readonly string[]).includes(role), role);
  }
  assert.deepEqual(new Set(Object.values(TEMPLATE_PREVIEW_ROLE)).size >= 6, true);
});

test('sample CVs avoid names of well-known Vietnamese companies', () => {
  const brands = [
    'Hòa Phát', 'Minh Long', 'Tân Cảng', 'Vinamilk', 'Viettel', 'Vingroup', 'FPT', 'Masan',
    'Thế Giới Di Động', 'Sacombank', 'Vietcombank', 'Techcombank', 'Thaco', 'Trung Nguyên', 'Biti',
  ];
  for (const role of SAMPLE_ROLES) {
    const text = JSON.stringify(createRoleSampleCv(role).content);
    for (const brand of brands) assert.ok(!text.includes(brand), `${role} mentions ${brand}`);
  }
});

test('each role is its folk-tale figure', () => {
  const names = SAMPLE_ROLES.map((r) => createRoleSampleCv(r).content.personalInfo.fullName);
  assert.deepEqual(names, [
    'Thằng Bờm', 'Mai An Tiêm', 'Tấm', 'Bà Nguyệt', 'Thạch Sanh', 'Ông Bụt', 'Lang Liêu', 'Thánh Gióng',
  ]);
});

test('covers follow the design, and neighbours are different people', () => {
  // The gallery shows the templates in the order of RESUME_TEMPLATES.
  const photo = RESUME_TEMPLATES.filter((t) => t.category === 'photo');
  const roles = photo.map((t) => TEMPLATE_PREVIEW_ROLE[t.id as PhotoTemplateId]);
  assert.deepEqual(roles, [
    'accounting', 'hr', 'marketing-content', 'it-helpdesk', 'sales', 'customer-service', 'it-helpdesk',
    'hr', 'sales', 'accounting', 'fresh-graduate', 'design', 'it-helpdesk', 'marketing-content',
  ]);
  roles.forEach((role, i) => assert.notEqual(role, roles[i + 1], photo[i].id));
});
