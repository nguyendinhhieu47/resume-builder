import assert from 'node:assert/strict';
import test from 'node:test';

import type { CoverLetterContent } from '@/contracts/cover-letter.contract';

import {
  completeContent,
  escapeHtml,
  insertParagraph,
  removeParagraph,
  senderFromCv,
  splitParagraphs,
  undoChange,
  withDesign,
} from '../letter-content.ts';

const sender: CoverLetterContent['sender'] = {
  fullName: 'Old',
  title: 'Dev',
  email: 'old@example.com',
  phone: '1',
  location: 'Hanoi',
  website: 'old.dev',
};

test('completeContent fills in what a letter leaves out', () => {
  const full = completeContent({ sender: { fullName: 'A' }, paragraphs: ['x'] });
  assert.equal(full.sender.fullName, 'A');
  assert.equal(full.sender.website, '');
  assert.deepEqual(full.recipient, { name: '', title: '', company: '', address: '' });
  assert.deepEqual(full.paragraphs, ['x']);
  assert.deepEqual(completeContent({}).paragraphs, []);
  assert.deepEqual(completeContent(full), full);
});

test('withDesign changes what was asked and keeps the rest', () => {
  const next = withDesign({ paperSize: 'a4', fontSize: 12, lineHeight: 1, marginMm: 10 }, { paperSize: 'letter' });
  assert.equal(next.paperSize, 'letter');
  assert.equal(next.fontSize, 12);
  assert.equal(withDesign(undefined, { fontFamily: 'mono' }).fontFamily, 'mono');
  assert.equal(withDesign({} as never, { fontFamily: 'mono' }).paperSize, 'a4');
});

test('removing a paragraph and putting it back keeps edits made in between', () => {
  const left = removeParagraph(['a', 'b', 'c'], 1);
  assert.deepEqual(left, ['a', 'c']);
  assert.deepEqual(insertParagraph(['a', 'c edited'], 1, 'b'), ['a', 'b', 'c edited']);
  assert.deepEqual(insertParagraph(['a'], 5, 'b'), ['a', 'b']);
});

test('splitParagraphs splits on blank lines and drops empty parts', () => {
  assert.deepEqual(splitParagraphs('one\r\n\r\n two \n \n\nthree\nstill three\n\n'), [
    'one',
    'two',
    'three\nstill three',
  ]);
  assert.deepEqual(splitParagraphs('  '), []);
});

test('senderFromCv keeps what the CV does not have', () => {
  const next = senderFromCv(sender, { fullName: 'New', title: '', email: 'new@example.com', linkedin: 'in/new' });
  assert.deepEqual(next, { ...sender, fullName: 'New', email: 'new@example.com', website: 'in/new' });
});

test('escapeHtml keeps text that looks like markup', () => {
  assert.equal(escapeHtml('p95 <2ms & "fast"'), 'p95 &lt;2ms &amp; &quot;fast&quot;');
});

test('undoChange keeps what was edited after the change', () => {
  const before = { fullName: 'Alex', email: 'a@x', phone: '1' };
  const after = { fullName: 'Lan', email: 'lan@x', phone: '1', website: 'lan.vn' };
  const now = { ...after, email: 'moi@x', phone: '2' };
  assert.deepEqual(undoChange(now, after, before), {
    fullName: 'Alex',
    email: 'moi@x',
    phone: '2',
    website: undefined,
  });
  assert.deepEqual(undoChange(after, after, before), { ...before, website: undefined });
});
