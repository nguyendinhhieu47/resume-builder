import assert from 'node:assert/strict';
import test from 'node:test';

import { INDUSTRY_PRESET_IDS } from '../../../../lib/resume-presets.ts';
import { editorView } from '../editor-selection.ts';
import { hasThirdRule, industryForTip, tipFor } from '../guide-tips.ts';

test('what the editor shows', () => {
  assert.equal(editorView(null), 'overview');
  assert.equal(editorView({ kind: 'header' }), 'basics');
  assert.equal(editorView({ kind: 'section', sectionId: 'profiles' }), 'basics');
  assert.equal(editorView({ kind: 'item', sectionId: 'skills', itemId: 's1' }), 'skills');
});

test('the tip follows what is open', () => {
  assert.equal(tipFor('split', null), 'overview');
  assert.equal(tipFor('split', { kind: 'header' }), 'basics');
  assert.equal(tipFor('split', { kind: 'section', sectionId: 'profiles' }), 'basics');
  assert.equal(tipFor('split', { kind: 'item', sectionId: 'experience', itemId: 'e1' }), 'experience');
  assert.equal(tipFor('templates', { kind: 'header' }), 'templates');
  assert.equal(tipFor('design', null), 'design');
  assert.equal(tipFor('ats', null), 'check');
  assert.equal(tipFor('ai', null), null);
});

test('two sections have a third rule', () => {
  assert.deepEqual(
    (['basics', 'experience', 'education', 'projects', 'references'] as const).filter(hasThirdRule),
    ['experience', 'projects'],
  );
});

test('the tip of the industry only when one was chosen', () => {
  assert.equal(industryForTip(undefined), null);
  assert.equal(industryForTip('general'), null);
  assert.equal(industryForTip('tech'), 'tech');
  assert.ok(INDUSTRY_PRESET_IDS.includes('tech'));
});
