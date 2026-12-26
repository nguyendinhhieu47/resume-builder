import assert from 'node:assert/strict';
import test from 'node:test';

import { pageLinks } from '../page-links.ts';

// What PDF.js does for a page of 842 points, drawn twice as large: the PDF measures from the bottom.
const viewport = {
  convertToViewportRectangle: ([x1, y1, x2, y2]: number[]) => [x1 * 2, (842 - y1) * 2, x2 * 2, (842 - y2) * 2],
};
const at = (url: string | undefined, rect = [10, 800, 60, 812]) => ({ url, rect });

test('a link of the PDF lies over its text on the drawn page', () => {
  assert.deepEqual(pageLinks([at('https://github.com/an')], viewport), [
    { url: 'https://github.com/an', label: 'https://github.com/an', left: 20, top: 60, width: 100, height: 24 },
  ]);
});

test('only web, mail and phone addresses are links', () => {
  const urls = ['javascript:alert(1)', 'file:///x', 'ftp://a.vn/', undefined, 'mailto:an@example.com', 'tel:+84900000000'];
  assert.deepEqual(
    pageLinks(urls.map((url) => at(url)), viewport).map(({ url, label }) => [url, label]),
    [['mailto:an@example.com', 'an@example.com'], ['tel:+84900000000', '+84900000000']]
  );
});

test('an address over several lines is said once', () => {
  const pieces = pageLinks([at('https://a.vn/x'), at('https://a.vn/x', [10, 780, 60, 792])], viewport);
  assert.deepEqual(pieces.map(({ label }) => label), ['https://a.vn/x', undefined]);
});
