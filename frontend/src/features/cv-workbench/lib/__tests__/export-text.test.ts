import assert from 'node:assert/strict';
import test from 'node:test';

import { parseJsonResume } from '../../../../lib/cv-import/parse-json.ts';
import { BLANK_CV } from '../cv-history-reducer.ts';
import { htmlLines, markdownItem, markdownLines } from '../export-text.ts';

test('a bullet of several lines stays one item of a Markdown list', () => {
  assert.equal(markdownItem('One line'), '- One line');
  assert.equal(markdownItem('First\nSecond\r\nThird\n'), '- First  \n  Second  \n  Third');
  // An empty line would end the item if the next one had no indent.
  assert.equal(markdownItem('First\n\nSecond'), '- First\n\n  Second');
});

test('lines of a Markdown paragraph stay lines', () => {
  assert.equal(markdownLines('First\nSecond\n\nThird'), 'First  \nSecond\n\nThird');
});

test('lines stay lines in the Word document', () => {
  assert.equal(htmlLines('First\r\nSecond\n\nThird\n'), 'First<br>Second<br><br>Third');
});

test('a bullet of several lines comes back from the JSON as it was', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const experience = [{ id, company: 'C', position: 'P', startDate: '2020', endDate: '2021', isCurrentRole: true, highlights: ['First\n\nSecond\nThird'], hidden: false }];
  const cv = { ...BLANK_CV, content: { ...BLANK_CV.content, experience } };
  assert.deepEqual(parseJsonResume(JSON.stringify(cv, null, 2)).content.experience, experience);
});
