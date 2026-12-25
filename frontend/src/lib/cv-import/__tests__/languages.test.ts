import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SUPPORTED_LOCALES } from '../../../i18n/locales.ts';
import { getDocumentPdfLabels } from '../../pdf-engine/pdf-labels.ts';
import { parseJsonResume } from '../parse-json.ts';
import { parseResumeText } from '../parse-text.ts';
import { readLanguageLevel } from '../parse-languages.ts';

const fromJson = (languages: { language: string; fluency?: string }[]) =>
  parseJsonResume(JSON.stringify({ basics: { name: 'Lê Minh Khuê' }, languages })).content.languages?.map(
    ({ language, fluency, certification }) => [language, fluency, certification]
  );
const fromText = (lines: string) =>
  parseResumeText(`Lê Minh Khuê\nkhue.le@example.com\nNgoại ngữ\n${lines}`).content.languages?.map(
    ({ language, fluency, certification }) => [language, fluency, certification]
  );

describe('the level of a language', () => {
  const LEVELS: [string, string, string | undefined][] = [
    ['IELTS 6.5', 'professional', 'IELTS 6.5'],
    ['Khá', 'professional', 'Khá'],
    ['Đọc tài liệu kỹ thuật', 'professional', 'Đọc tài liệu kỹ thuật'],
    ['Native', 'native', undefined],
    ['Native speaker', 'native', undefined],
    ['Thành thạo (IELTS 7.5)', 'fluent', 'IELTS 7.5'],
    ['Intermediate (JLPT N3)', 'intermediate', 'JLPT N3'],
    ['Fluent, court interpreter', 'fluent', 'Fluent, court interpreter'],
    ['B2', 'professional', 'B2'],
  ];

  it('one that EzCV has no name for keeps its words, from JSON Resume as from a text', () => {
    for (const [text, fluency, certification] of LEVELS) {
      assert.deepEqual(fromJson([{ language: 'Tiếng Anh', fluency: text }]), [['Tiếng Anh', fluency, certification]], text);
      assert.deepEqual(fromText(`Tiếng Anh: ${text}`), [['Tiếng Anh', fluency, certification]], text);
    }
    assert.deepEqual(fromJson([{ language: 'Tiếng Anh' }]), [['Tiếng Anh', 'professional', undefined]]);
  });

  it('the levels that EzCV prints come back as they were', () => {
    for (const locale of SUPPORTED_LOCALES) {
      for (const [fluency, label] of Object.entries(getDocumentPdfLabels(locale).fluency)) {
        assert.deepEqual(readLanguageLevel(label), { fluency }, `${locale} ${label}`);
        assert.deepEqual(readLanguageLevel(`${label} (IELTS 7.0)`), { fluency, certification: 'IELTS 7.0' });
      }
    }
  });
});

it('a level that a narrow column broke is one level', () => {
  assert.deepEqual(fromText('Tiếng Nhật: Thành thạo (JLPT\nN2)\nTiếng Anh: IELTS 6.5'), [['Tiếng Nhật', 'fluent', 'JLPT N2'], ['Tiếng Anh', 'professional', 'IELTS 6.5']]);
});

it('several languages on one line are several entries', () => {
  assert.deepEqual(fromText('German (native), English (C1), French - basic'), [
    ['German', 'native', undefined], ['English', 'fluent', 'C1'], ['French', 'elementary', undefined],
  ]);
  assert.deepEqual(fromText('Tiếng Anh: IELTS 6.5, TOEIC 800'), [['Tiếng Anh', 'professional', 'IELTS 6.5, TOEIC 800']]);
  assert.deepEqual(fromText('Tiếng Anh: nghe, nói tốt'), [['Tiếng Anh', 'professional', 'nghe, nói tốt']]);
});
