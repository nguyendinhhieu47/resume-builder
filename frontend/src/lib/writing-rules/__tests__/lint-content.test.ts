import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countExportPlaceholders, lintCvContent } from '../lint.ts';

test('paths and item ids', () => {
  const findings = lintCvContent({
    personalInfo: { summary: 'I am passionate' },
    experience: [
      { id: 'e1', highlights: ['Led a team of 5'] },
      { id: 'e2', highlights: ['Năng động'] },
    ],
  });
  const exp = findings.find((f) => f.path === 'experience[1].highlights[0]');
  assert.deepEqual(exp && { code: exp.code, itemId: exp.itemId }, { code: 'buzzword', itemId: 'e2' });
  const summary = findings.filter((f) => f.path === 'personalInfo.summary');
  assert.deepEqual(summary.map((f) => f.code).sort(), ['buzzword', 'firstPerson']);
  assert.ok(summary.every((f) => f.itemId === undefined));
});

test('skills are never linted', () => {
  assert.deepEqual(lintCvContent({ skills: [{ name: 'Team player', keywords: ['passionate'] }] }), []);
});

test('education uses the reduced set', () => {
  assert.deepEqual(lintCvContent({ education: [{ id: 'ed', highlights: ['Responsible for I'] }] }), []);
});

test('project description and volunteer bullets are linted', () => {
  const findings = lintCvContent({
    projects: [{ id: 'p1', description: 'A seamless tool', highlights: [] }],
    volunteer: [{ id: 'v1', highlights: ['Helped kids'] }],
  });
  assert.deepEqual(
    findings.map((f) => [f.path, f.code]),
    [['projects[0].description', 'aiCliche'], ['volunteer[0].highlights[0]', 'weakOpener']],
  );
});

test('tolerates malformed content', () => {
  assert.deepEqual(
    lintCvContent({ experience: [{ highlights: [42, null, { a: 1 }] }], personalInfo: null, projects: 'x' }),
    [],
  );
  assert.deepEqual(lintCvContent(undefined), []);
  assert.deepEqual(lintCvContent({ experience: [null, 3, { highlights: 'x' }] }), []);
});

test('export placeholders skip hidden items', () => {
  const content = {
    personalInfo: { summary: '' },
    experience: [
      { id: 'a', highlights: ['Grew sales [X%] for [N clients]'] },
      { id: 'b', hidden: true, highlights: ['Cut cost [Y%]'] },
    ],
  };
  assert.equal(countExportPlaceholders(content), 2);
});

test('fast enough for every keystroke', () => {
  const bullet = Array.from({ length: 30 }, (_, i) => `word${i}`).join(' ');
  const content = {
    personalInfo: { summary: Array.from({ length: 60 }, () => 'năng').join(' ') },
    experience: Array.from({ length: 8 }, (_, i) => ({ id: `e${i}`, highlights: Array(8).fill(bullet) })),
  };
  lintCvContent(content);
  const runs = 20;
  const start = performance.now();
  for (let i = 0; i < runs; i++) lintCvContent(content);
  const mean = (performance.now() - start) / runs;
  assert.ok(mean < 20, `mean ${mean.toFixed(2)} ms`);
});
