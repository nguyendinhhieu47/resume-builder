import '../../../../lib/pdf-engine/__tests__/load-tsx.mjs';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const { newLetterContent } = await import('../new-letter.ts');
const { createDefaultCoverLetterContent, toCoverLetterDetail } = await import('../../../../lib/workspace/seed-data.ts');
const { CoverLetterContentSchema } = await import('../../../../contracts/cover-letter.contract.ts');

const SAMPLE = /Mercer|example\.com|555|San Francisco|Acme|42%|Engineer|Golang|\bGo\b|TypeScript/;
const person = { fullName: 'Lê Hà', title: 'Kế toán', email: 'ha@congty.vn', phone: '0900 000 001', linkedin: 'linkedin.com/in/ha', summary: 'x' };

const LOCALES = readdirSync(new URL('../../../../i18n/messages/', import.meta.url));
const messagesOf = (locale: string) =>
  JSON.parse(readFileSync(new URL(`../../../../i18n/messages/${locale}/workspace.json`, import.meta.url), 'utf8')).coverLetter as Record<string, string>;
const wordsOf = (locale: string) => (key: string, values: Record<string, string> = {}) =>
  messagesOf(locale)[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);

test('a letter nobody wrote in is empty: no stored letter has a sample person', () => {
  const texts = (value: unknown): string[] =>
    typeof value === 'string' ? [value] : Object.values(value as object).flatMap(texts);
  assert.deepEqual(texts(createDefaultCoverLetterContent()).filter(Boolean), []);
  const stored = { id: 'l', docType: 'cover_letter', title: 'T', slug: 't', createdAt: '', updatedAt: '' };
  assert.deepEqual(texts(toCoverLetterDetail(stored as never).content).filter(Boolean), []);
});

for (const locale of LOCALES) {
  test(`${locale}: a new letter is from the person of the CV, in the words of the template`, () => {
    const letter = newLetterContent(person, wordsOf(locale), locale, new Date(2026, 11, 25));
    assert.ok(CoverLetterContentSchema.safeParse(letter).success);
    assert.deepEqual(letter.sender, {
      fullName: 'Lê Hà', title: 'Kế toán', email: 'ha@congty.vn', phone: '0900 000 001', location: '', website: 'linkedin.com/in/ha',
    });
    assert.deepEqual(letter.recipient, { name: '', title: '', company: '', address: '' });
    assert.equal(letter.paragraphs.length, 3);
    assert.match(letter.paragraphs[0], /Kế toán/);
    assert.match(letter.paragraphs[1], /\[.+\]/, 'what the person did is for them to say');
    assert.match(letter.date, /2026/);
    assert.ok(letter.greeting && letter.signOff);
    if (locale !== 'en') assert.doesNotMatch(letter.greeting + letter.signOff + letter.date, /[A-Z][a-z]+ly|Dear|December/);
    assert.doesNotMatch(JSON.stringify(letter), SAMPLE);
  });
}

test('without a CV the sender is empty', () => {
  const letter = newLetterContent(undefined, wordsOf('vi'), 'vi');
  assert.equal(letter.sender.fullName, '');
  assert.doesNotMatch(JSON.stringify(letter), SAMPLE);
});

test('the PDF of an empty letter has no words of its own', async () => {
  const { generateCoverLetterPdfBlob } = await import('../../../../lib/pdf-engine/cover-letter-pdf-document.tsx');
  const { readPdf } = await import('../../../../lib/pdf-engine/__tests__/pdf-contents.ts');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(readFileSync(new URL(`../../../../../public${url}`, import.meta.url)));
  try {
    const stored = { id: 'l', docType: 'cover_letter', title: 'T', slug: 't', createdAt: '', updatedAt: '' };
    const blob = await generateCoverLetterPdfBlob(toCoverLetterDetail(stored as never));
    assert.equal((await readPdf(new Uint8Array(await blob.arrayBuffer()))).text.trim(), '');
  } finally {
    globalThis.fetch = realFetch;
  }
});
