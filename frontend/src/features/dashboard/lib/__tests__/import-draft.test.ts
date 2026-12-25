import { test } from 'node:test';
import assert from 'node:assert/strict';

import { CvImportError, sanitizeImportedCvContent } from '../../../../lib/cv-import/normalize-cv.ts';
import {
  IMPORT_TITLE_MAX,
  clipTitle,
  importErrorKey,
  importSections,
  isImportTooLarge,
  prepareImportedDraft,
  readPastedCv,
} from '../import-draft.ts';

const draft = (notImported: string[] = [], warnings: string[] = []) => ({
  title: 'CV',
  templateId: 'harvard-ats-clean',
  content: sanitizeImportedCvContent({ personalInfo: { summary: 'Hello' } }),
  sourceFormat: 'text' as const,
  detectedLanguage: 'en' as const,
  warnings,
  review: { notImported, missingContact: false },
});

test('unplaced lines go to the end of the summary only when kept', () => {
  assert.equal(prepareImportedDraft(draft(['a', 'b']), true).content.personalInfo.summary, 'Hello\n\na\nb');
  assert.equal(prepareImportedDraft(draft(['a']), false).content.personalInfo.summary, 'Hello');
  // With no structure the summary already has everything.
  assert.equal(prepareImportedDraft(draft(['a'], ['low_structure']), true).content.personalInfo.summary, 'Hello');
});

test('only sections with entries are listed, with three names at most', () => {
  const content = sanitizeImportedCvContent({
    skills: ['A', 'B', 'C', 'D'].map((name) => ({ name, keywords: [] })),
  });
  assert.deepEqual(importSections(content), [{ key: 'importCountSkills', count: 4, preview: 'A · B · C…' }]);
});

test('skills without a group name are shown by the first of them', () => {
  const content = sanitizeImportedCvContent({ skills: [{ name: '', keywords: ['Excel', 'MISA', 'Word', 'Zalo'] }] });
  assert.deepEqual(importSections(content), [{ key: 'importCountSkills', count: 1, preview: 'Excel, MISA, Word' }]);
});

test('each failure has its own message', () => {
  assert.equal(importErrorKey(new CvImportError('PDF_EMPTY_TEXT', '')), 'importErrorPdfEmpty');
  assert.equal(importErrorKey(new Error('corrupt')), 'importErrorUnreadable');
});

test('a paste is read as JSON or as text, and an empty one is refused', () => {
  assert.throws(() => readPastedCv('  \n '), { code: 'EMPTY_TEXT' });
  assert.throws(() => readPastedCv('{ broken'), { code: 'INVALID_JSON' });
  assert.equal(readPastedCv('Nguyen Van A\nExperience\nDid things').sourceFormat, 'text');
});

test('a title fits the database, its slug included', () => {
  assert.equal(Array.from(clipTitle('😀'.repeat(300))).length <= IMPORT_TITLE_MAX, true);
  assert.equal(clipTitle('x'.repeat(300)).length, IMPORT_TITLE_MAX);
  assert.equal(clipTitle('CV'), 'CV');
});

test('a CV too big for one request is told before it is sent', () => {
  assert.equal(isImportTooLarge(draft()), false);
  const big = draft();
  big.content.personalInfo.summary = 'ệ'.repeat(800_000);
  assert.equal(isImportTooLarge(big), true);
});
