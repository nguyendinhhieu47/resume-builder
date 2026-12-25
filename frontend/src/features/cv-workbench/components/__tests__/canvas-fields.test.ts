import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { pdfFieldKeys, type PageMapFieldNode } from '../../../../lib/pdf-engine/page-map.ts';
import { currentBulletIndex, fieldNodeFor, isFieldInCv } from '../canvas/canvas-fields.ts';
import { SAMPLE_CV_DATA } from '../../lib/sample-data.ts';

const cv = SAMPLE_CV_DATA;
const job = cv.content.experience[0];
const style = { fontCategory: 'serif', fontSizePt: 10, color: 'ink', bgColor: 'paper', editorKind: 'inline', multiline: true } as const;

const bullet = (index: number, y: number, over: Partial<PageMapFieldNode> = {}) =>
  ({
    kind: 'itemHighlight',
    sectionId: 'experience',
    itemId: job.id,
    index,
    key: pdfFieldKeys.itemHighlight('experience', job.id, index),
    page: 0,
    x: 50,
    y,
    width: 400,
    height: 24,
    style,
    ...over,
  }) as PageMapFieldNode;

const title: PageMapFieldNode = {
  kind: 'headerField',
  field: 'title',
  key: pdfFieldKeys.headerField('title'),
  page: 0,
  x: 50,
  y: 60,
  width: 300,
  height: 14,
  style,
};

const map = (fields: PageMapFieldNode[], pages = 1) => ({
  pages: Array.from({ length: pages }, () => ({ width: 595, height: 842 })),
  nodes: [],
  fields,
});

describe('fieldNodeFor', () => {
  it('finds the field on the page', () => {
    assert.equal(fieldNodeFor(title.key, map([title]), null), title);
  });

  it('keeps the box of a field that left the page because its text was cleared', () => {
    assert.deepEqual(fieldNodeFor(title.key, map([]), title), title);
  });

  it('keeps that box on a page that exists', () => {
    assert.equal(fieldNodeFor(title.key, map([]), { ...title, page: 2 })?.page, 0);
  });

  it('puts a new bullet under the one before it until the page is drawn again', () => {
    const key = pdfFieldKeys.itemHighlight('experience', job.id, 2);
    const node = fieldNodeFor(key, map([bullet(0, 100), bullet(1, 130)]), null);
    assert.equal(node?.key, key);
    assert.equal(node?.kind === 'itemHighlight' && node.index, 2);
    assert.ok(node && node.y >= 154);
    assert.equal(node?.x, 50);
    assert.ok(node && node.height < 24, 'one line high');
  });

  it("does not use another entry's box", () => {
    const key = pdfFieldKeys.itemHighlight('experience', 'other', 0);
    assert.equal(fieldNodeFor(key, map([title]), title), undefined);
  });

  it('puts the first bullet of an entry under the entry, in the style of the other bullets', () => {
    const key = pdfFieldKeys.itemHighlight('experience', 'other', 0);
    const entry = { kind: 'item', sectionId: 'experience', itemId: 'other', key: 'k', page: 0, x: 45, y: 400, width: 500, height: 30 } as const;
    const node = fieldNodeFor(key, { ...map([bullet(0, 100)]), nodes: [entry] }, null);
    assert.equal(node?.y, 430);
    assert.equal(node?.style, style);
  });

  it('knows nothing without a key', () => {
    assert.equal(fieldNodeFor(null, map([title]), title), undefined);
  });
});

describe('isFieldInCv', () => {
  it('accepts the header, a section title and what an entry has', () => {
    assert.equal(isFieldInCv(cv, title), true);
    assert.equal(isFieldInCv(cv, { kind: 'sectionTitle', sectionKey: 'experience' }), true);
    assert.equal(isFieldInCv(cv, { kind: 'itemField', sectionId: 'experience', itemId: job.id, field: 'company' }), true);
    assert.equal(isFieldInCv(cv, bullet(0, 0)), true);
  });

  it('refuses a bullet or an entry that was removed', () => {
    assert.equal(isFieldInCv(cv, bullet(job.highlights.length, 0)), false);
    assert.equal(isFieldInCv(cv, { kind: 'itemField', sectionId: 'experience', itemId: 'gone', field: 'company' }), false);
  });

  it('refuses an entry that is hidden from the PDF', () => {
    const hidden = { ...cv, content: { ...cv.content, experience: [{ ...job, hidden: true }] } };
    assert.equal(isFieldInCv(hidden, bullet(0, 0)), false);
  });
});

describe('currentBulletIndex', () => {
  const at = (index: number) => ({ sectionId: 'experience', itemId: 'a', index });

  it('is the index on the page when nothing changed since', () => {
    assert.equal(currentBulletIndex(at(3), []), 3);
  });

  it('follows a bullet removed or added above', () => {
    assert.equal(currentBulletIndex(at(3), [{ ...at(1), change: 'removed' }]), 2);
    assert.equal(currentBulletIndex(at(3), [{ ...at(1), change: 'added' }]), 4);
    assert.equal(currentBulletIndex(at(3), [{ ...at(1), change: 'added' }, { ...at(1), change: 'removed' }]), 3);
  });

  it('ignores changes below it and in other entries', () => {
    assert.equal(currentBulletIndex(at(1), [{ ...at(3), change: 'removed' }]), 1);
    assert.equal(currentBulletIndex(at(3), [{ sectionId: 'experience', itemId: 'b', index: 0, change: 'removed' }]), 3);
  });

  it('is null for a bullet that is gone', () => {
    assert.equal(currentBulletIndex(at(2), [{ ...at(2), change: 'removed' }]), null);
  });
});
