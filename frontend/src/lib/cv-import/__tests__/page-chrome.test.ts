import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isPageNumberLine } from '../page-chrome.ts';
import { parseResumeText } from '../parse-text.ts';
import { reconstructPdfPage, type PositionedPdfSpan } from '../pdf-layout.ts';
import { reviewImportedCv } from '../review-import.ts';

const HEAD = 'Lê Minh Khuê\nkhue.le@example.com\n';
const at = (x: number, y: number, text: string, width = text.length * 5): PositionedPdfSpan => ({ x, y, width, height: 10, text });

describe('page numbers', () => {
  it('a line that holds nothing else is one', () => {
    for (const line of ['Page 2', 'page 2 of 3', 'Trang 2', 'Trang 2 / 3', 'Trang 2/3', 'Trang 1 trên 2', '2/3', '2 / 3', '- Page 1 -', '第 1 页 / 共 2 页', '第 1 頁 / 共 2 頁', '1 / 2 ページ', '1 / 2 페이지']) {
      assert.equal(isPageNumberLine(line), true, line);
    }
  });

  it('a line of the CV is none', () => {
    for (const line of [
      'Khách sạn Biển Xanh, Nha Trang 03/2019 - 05/2021', 'Mở chi nhánh Nha Trang 2 năm 2021', 'Nha Trang 2', 'Viết lại trang 404 và trang chủ',
      'Trang 404', 'Built landing page 3 of 4', 'Landing page 3', 'Page 1 rankings for 40 keywords', '05/2018', '12/24', '3/2', 'GPA 3/4', '7',
      'Wrote letters - curriculum vitae checks', 'Lê Minh Khuê - Trang 2 / 3',
    ]) {
      assert.equal(isPageNumberLine(line), false, line);
    }
  });
});

describe('a text in any format', () => {
  it('keeps the lines with "trang" or "page" and a number', () => {
    for (const sourceFormat of ['pdf', 'docx', 'markdown', 'text'] as const) {
      const { content, review } = parseResumeText(
        `${HEAD}Kinh nghiệm làm việc\nLễ tân\nKhách sạn Biển Xanh, Nha Trang 03/2019 - 05/2021\n- Mở chi nhánh Nha Trang 2 năm 2021\n- Viết lại trang 404\nTrang 1 / 2\n- Built landing page 3 of 4`,
        { sourceFormat }
      );
      const [{ company, location, startDate, endDate, highlights }] = content.experience;
      assert.deepEqual([company, location, startDate, endDate], ['Khách sạn Biển Xanh', 'Nha Trang', '03/2019', '05/2021']);
      assert.deepEqual(highlights, ['Mở chi nhánh Nha Trang 2 năm 2021', 'Viết lại trang 404', 'Built landing page 3 of 4']);
      assert.deepEqual(review?.notImported, []);
    }
  });

  it('keeps a remark on a confidential CV, or lists it', () => {
    const { content, review } = parseResumeText(`${HEAD}Kỹ năng\nExcel\nSoạn mẫu thư – Curriculum Vitae\nHồ sơ bảo mật`);
    const all = JSON.stringify([content, review?.notImported]);
    for (const text of ['Soạn mẫu thư', 'Curriculum Vitae', 'Hồ sơ bảo mật']) assert.ok(all.includes(text), text);
  });
});

describe('the margins of a PDF', () => {
  const BODY = [at(45, 700, 'SKILLS'), at(45, 680, 'Excel, Word, reports')];

  it('a page number goes, with the name beside it', () => {
    for (const footer of [
      [at(250, 40, 'Maya Lindqvist — Page 1 of 2')], [at(250, 40, 'Page 1 of 2 | Maya Lindqvist')], [at(45, 40, 'Maya Lindqvist'), at(480, 40, 'Page 1 of 2')],
      [at(45, 40, 'Maya Lindqvist'), at(480, 40, 'Page'), at(503, 40, '1', 5), at(511, 40, 'of', 10), at(524, 40, '2', 5)],
    ]) {
      assert.deepEqual(reconstructPdfPage([...BODY, ...footer]), { lines: ['SKILLS', 'Excel, Word, reports'], margins: ['Maya Lindqvist'] });
    }
    assert.deepEqual(reconstructPdfPage([...BODY, at(290, 40, '2')]), { lines: ['SKILLS', 'Excel, Word, reports'], margins: [] });
    assert.deepEqual(reconstructPdfPage([...BODY, at(45, 40, 'Maya Lindqvist — Confidential Resume')]).margins, ['Maya Lindqvist']);
  });

  it('text of the CV that reaches into them stays', () => {
    for (const last of [
      [at(45, 60, 'Khách sạn Biển Xanh, Nha Trang 2')], [at(45, 60, 'Built landing page 3 of 4')], [at(45, 60, 'Nha Trang'), at(420, 60, '03/2019 - 05/2021')],
    ]) {
      const text = last.map((span) => span.text).join('  ');
      assert.deepEqual(reconstructPdfPage([...BODY, ...last]), { lines: ['SKILLS', 'Excel, Word, reports', text], margins: [] });
    }
    // A side column that ends at the height of the page number.
    const side = [at(45, 52, 'Swimming'), at(45, 40, 'Reading'), at(480, 40, 'Page 1 of 2')];
    assert.deepEqual(reconstructPdfPage([...BODY, ...side]), { lines: ['SKILLS', 'Excel, Word, reports', 'Swimming', 'Reading'], margins: [] });
  });

  it('what stood beside a page number and is nowhere in the CV is listed', () => {
    const text = `${HEAD}Kỹ năng\nExcel`;
    assert.deepEqual(parseResumeText(text, { margins: ['Lê Minh Khuê', 'Ứng tuyển vị trí Kế toán', 'Ứng tuyển vị trí Kế toán'] }).review?.notImported, ['Ứng tuyển vị trí Kế toán']);
  });
});

describe('the review step', () => {
  const { content } = parseResumeText(`${HEAD}Kỹ năng\nExcel, Word, Phỏng vấn, Đào tạo`);
  const listed = (...lines: string[]) => reviewImportedCv(content, lines).notImported;

  it('lists a line as soon as one of its words is missing', () => {
    assert.deepEqual(listed('Excel, Word, Phỏng vấn, Đào tạo, Figma'), ['Excel, Word, Phỏng vấn, Đào tạo, Figma']);
    assert.deepEqual(listed('Figma'), ['Figma']);
    assert.deepEqual(listed('Trang 404'), ['Trang 404']);
  });

  it('does not list what is there in another order or without its signs', () => {
    assert.deepEqual(listed('• Đào tạo | Phỏng vấn', '**Excel** (Word)'), []);
  });
});
