import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

/** The characters that Chinese, Japanese and Korean share must not come from two fonts. */
const FIRST = { 'zh-TW': 'zh-tw', ja: 'ja', ko: 'ko' };

test('each language has its own fonts first', () => {
  assert.match(css, /:root \{[^}]*--font-cjk: var\(--font-zh-cn\)/);
  for (const [lang, font] of Object.entries(FIRST)) {
    const rule = new RegExp(`:root:lang\\(${lang}\\) \\{\\s*--font-cjk: ([^;]+);`).exec(css)?.[1] ?? '';
    const order = [...rule.matchAll(/--font-([a-z-]+)/g)].map((match) => match[1]);
    assert.equal(order[0], font, lang);
    assert.deepEqual([...order].sort(), ['ja', 'ko', 'zh-cn', 'zh-tw'], lang);
  }
});
