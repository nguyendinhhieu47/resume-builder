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

describe('the result of a test', () => {
  const RESULTS: [string, string][] = [
    ['IELTS 8.0', 'fluent'], ['IELTS 7.0', 'fluent'], ['IELTS 5.5', 'professional'], ['IELTS 5.0', 'intermediate'], ['IELTS 3.5', 'elementary'],
    ['TOEIC 945', 'fluent'], ['TOEIC 785', 'professional'], ['TOEIC L&R: 600', 'intermediate'], ['TOEIC 350', 'elementary'],
    ['TOEFL iBT 95', 'fluent'], ['TOEFL 80', 'professional'], ['TOEFL iBT 50', 'intermediate'], ['TOEFL iBT 4.5', 'professional'], ['TOEFL iBT 20', 'elementary'],
    ['JLPT N1', 'professional'], ['N2', 'professional'], ['JLPT N3', 'intermediate'], ['N4', 'elementary'], ['JLPT N5', 'elementary'],
    ['HSK 6', 'fluent'], ['HSK 4', 'professional'], ['HSK3', 'intermediate'], ['HSK 1', 'elementary'],
    ['TOPIK 5', 'fluent'], ['TOPIK II 4급', 'professional'], ['TOPIK 3', 'intermediate'], ['TOPIK 2', 'elementary'],
    ['C1', 'fluent'], ['B2', 'professional'], ['B1', 'intermediate'], ['A2', 'elementary'],
  ];

  it('says the level, and its words stay', () => {
    for (const [text, fluency] of RESULTS) {
      const draft = parseResumeText(`Lê Minh Khuê\nkhue.le@example.com\nNgoại ngữ\nTiếng Anh: ${text}`);
      const [entry] = draft.content.languages ?? [];
      assert.deepEqual([entry.fluency, entry.certification], [fluency, text], text);
      assert.deepEqual(draft.languagesWithoutLevel, [], text);
    }
  });

  it('comes after a level in words', () => {
    assert.deepEqual(readLanguageLevel('Trung cấp (IELTS 7.5)'), { fluency: 'intermediate', certification: 'IELTS 7.5' });
  });

  it('is read without a sign after the language', () => {
    assert.deepEqual(fromText('Tiếng Nhật JLPT N5'), [['Tiếng Nhật', 'elementary', 'JLPT N5']]);
  });
});

describe('a language without a known level', () => {
  const LINES = ['Tiếng Thái', 'Tiếng Pháp: đang học', 'Tiếng Anh: TOEFL ITP 550', 'Tiếng Hàn: TOPIK 9', 'Tiếng Nhật: N3', 'Tiếng Đức: Professional', 'Tiếng Ý: Giao tiếp công việc'];

  it('is named for the review, from a text', () => {
    const draft = parseResumeText(`Lê Minh Khuê\nkhue.le@example.com\nNgoại ngữ\n${LINES.join('\n')}`);
    assert.deepEqual(draft.languagesWithoutLevel, ['Tiếng Thái', 'Tiếng Pháp', 'Tiếng Anh', 'Tiếng Hàn']);
    assert.deepEqual(draft.content.languages?.slice(0, 2).map(({ fluency, certification }) => [fluency, certification]), [['professional', undefined], ['professional', 'đang học']]);
    assert.ok(!draft.content.languages?.some((entry) => 'isLevelUnknown' in entry));
  });

  it('is named for the review, from JSON Resume', () => {
    const languages = [{ language: 'Thai' }, { language: 'French', fluency: 'Learning' }, { language: 'Japanese', fluency: 'JLPT N3' }];
    const draft = parseJsonResume(JSON.stringify({ basics: { name: 'Lê Minh Khuê' }, languages }));
    assert.deepEqual(draft.languagesWithoutLevel, ['Thai', 'French']);
  });
});
