import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWritingRulesPrompt } from '../prompt.ts';
import { WRITING_EXAMPLES } from '../rules.ts';

test('brief prompt names every rule', () => {
  for (const lang of ['en', 'vi'] as const) {
    const brief = buildWritingRulesPrompt(lang, 'brief');
    for (const id of ['R1', 'R2', 'R3', 'R4', 'R5', 'R6']) assert.ok(brief.includes(id), `${lang} ${id}`);
    assert.ok(brief.split('\n').length <= 12, `${lang} brief has ${brief.split('\n').length} lines`);
  }
});

test('full prompt lists the lexicon and examples', () => {
  const full = buildWritingRulesPrompt('en', 'full');
  for (const s of ['năng động', 'responsible for', 'spearheaded']) assert.ok(full.includes(s), s);
  for (const ex of WRITING_EXAMPLES) assert.ok(full.includes(ex.good), ex.good);
});

test('brief tells the writer to keep the CV language', () => {
  assert.match(buildWritingRulesPrompt('en', 'brief'), /same language as the CV/i);
});
