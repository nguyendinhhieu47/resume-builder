import assert from 'node:assert/strict';
import test from 'node:test';

import { CvContentSchema } from '../../../contracts/cv.contract.ts';
import { sanitizeImportedCvContent } from '../../cv-import/normalize-cv.ts';
import { createStarterCvForIndustry } from '../../starter-cv.ts';
import { CONTACT_ICON_PATHS } from '../contact-icons.ts';
import { buildContactItems, type ContactKind } from '../contact-items.ts';
import { getDocumentPdfLabels } from '../pdf-labels.ts';

const vi = getDocumentPdfLabels('vi');

function fullContent() {
  const content = structuredClone(createStarterCvForIndustry('business').content);
  content.profiles = [];
  content.personalInfo = {
    ...content.personalInfo,
    phone: '0901 234 567',
    email: 'ngoc@example.com',
    dateOfBirth: '18/12/1997',
    gender: 'female',
    location: '12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
    website: 'https://ngoc.design',
  };
  return content;
}

test('buildContactItems photo order puts phone first and localises gender', () => {
  const items = buildContactItems(fullContent(), vi, 'photo');
  assert.deepEqual(
    items.map((i) => i.kind),
    ['phone', 'email', 'dob', 'gender', 'location', 'website']
  );
  assert.equal(items.find((i) => i.kind === 'gender')?.value, 'Nữ');
  assert.equal(items.find((i) => i.kind === 'phone')?.label, 'Điện thoại');
  assert.equal(items.find((i) => i.kind === 'location')?.label, 'Địa chỉ');
});

test('buildContactItems legacy order appends date of birth and gender after profiles', () => {
  const content = fullContent();
  content.profiles = [{ id: '00000000-0000-4000-8000-000000000001', network: 'LinkedIn', username: 'ngoc', url: 'https://linkedin.com/in/ngoc', hidden: false }];
  const items = buildContactItems(content, getDocumentPdfLabels('en'), 'legacy');
  assert.deepEqual(
    items.map((i) => i.kind),
    ['email', 'phone', 'location', 'website', 'linkedin', 'dob', 'gender']
  );
  assert.equal(items.at(-1)?.value, 'Female');
});

const texts = (content: Parameters<typeof buildContactItems>[0]) => buildContactItems(content, {}, 'legacy').map(({ value }) => value);

test('the header contacts are unchanged for existing starter CVs', () => {
  assert.deepEqual(texts(createStarterCvForIndustry('business').content), [
    'cleopatra@example.com',
    '+84 909 123 456',
    'Ho Chi Minh City, Vietnam',
    'https://cleopatra.example.com',
    'LinkedIn: @cleopatra-example',
  ]);
  const c = structuredClone(createStarterCvForIndustry('tech').content);
  c.personalInfo.linkedin = 'https://linkedin.com/in/x';
  c.profiles = [
    ...c.profiles,
    { id: '00000000-0000-4000-8000-000000000009', network: 'LinkedIn', username: 'x', url: 'https://www.linkedin.com/in/x/', hidden: false },
    { id: '00000000-0000-4000-8000-000000000010', network: 'Dribbble', url: 'https://dribbble.com/y', hidden: false },
  ];
  assert.deepEqual(texts(c), [
    'ada.lovelace@example.com',
    '+1 (555) 019-2834',
    'San Francisco, CA',
    'https://ada-lovelace.example.com',
    'https://linkedin.com/in/x',
    'GitHub: @ada-lovelace-example',
    'LinkedIn: @ada-lovelace-example',
    'https://dribbble.com/y',
  ]);
});

test('buildContactItems skips empty fields', () => {
  const content = structuredClone(createStarterCvForIndustry('business').content);
  content.profiles = [];
  content.personalInfo = { fullName: 'Lan', title: '', email: '' };
  assert.deepEqual(buildContactItems(content, vi, 'photo'), []);
  assert.deepEqual(buildContactItems(content, vi, 'legacy'), []);
});

test('every ContactKind has an icon', () => {
  const kinds: ContactKind[] = ['phone', 'email', 'dob', 'gender', 'location', 'website', 'linkedin', 'github', 'profile'];
  for (const k of kinds) {
    assert.ok(CONTACT_ICON_PATHS[k]?.length > 0, `missing icon for ${k}`);
    for (const d of CONTACT_ICON_PATHS[k]) assert.match(d, /^[Mm]/);
  }
});

test('icon paths use only M, L, C and Z with plain numbers (the PDF engine mis-draws arcs and shorthands)', () => {
  for (const [kind, paths] of Object.entries(CONTACT_ICON_PATHS)) {
    for (const d of paths) {
      assert.match(d, /^[MLCZ0-9 .-]+$/, `${kind}: unsupported command in ${d}`);
      assert.doesNotMatch(d, /\d*\.\d+\./, `${kind}: compact decimals in ${d}`);
    }
  }
});

test('CvContentSchema accepts date of birth and gender and rejects unknown genders', () => {
  const base = createStarterCvForIndustry('business').content;
  const ok = CvContentSchema.parse({ ...base, personalInfo: { ...base.personalInfo, gender: 'male', dateOfBirth: '18/12/1997' } });
  assert.equal(ok.personalInfo.gender, 'male');
  assert.equal(ok.personalInfo.dateOfBirth, '18/12/1997');
  assert.equal(
    CvContentSchema.safeParse({ ...base, personalInfo: { ...base.personalInfo, gender: 'x' } }).success,
    false
  );
});

test('sanitizeImportedCvContent keeps date of birth and drops an invalid gender', () => {
  const base = createStarterCvForIndustry('business').content;
  const kept = sanitizeImportedCvContent({ ...base, personalInfo: { ...base.personalInfo, dateOfBirth: ' 18/12/1997 ', gender: 'other' } });
  assert.equal(kept.personalInfo.dateOfBirth, '18/12/1997');
  assert.equal(kept.personalInfo.gender, 'other');
  const dropped = sanitizeImportedCvContent({ ...base, personalInfo: { ...base.personalInfo, gender: 'x' } });
  assert.equal('gender' in dropped.personalInfo, false);
});

test('splitBreakableChunks keeps short values whole and splits long URLs without changing the text', async () => {
  const { splitBreakableChunks } = await import('../contact-items.ts');
  assert.deepEqual(splitBreakableChunks('0903 418 275'), ['0903 418 275']);
  assert.deepEqual(splitBreakableChunks('quocbao.tran@example.com'), ['quocbao.tran@example.com']);
  const url = 'https://www.linkedin.com/in/nguyen-hoang-bao-ngoc-1997a2b3c4';
  const chunks = splitBreakableChunks(url);
  assert.equal(chunks.join(''), url);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((c) => c.length <= 20), JSON.stringify(chunks));
  assert.equal(chunks[0], 'https://');
  const run = 'a'.repeat(50);
  assert.equal(splitBreakableChunks(run).join(''), run);
  assert.ok(splitBreakableChunks(run).every((c) => c.length <= 20));
  const address = '27 Trần Phú, Quận Hải Châu, Đà Nẵng, Việt Nam, khu phố số 12';
  assert.deepEqual(splitBreakableChunks(address), [address]);
});
