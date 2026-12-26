import assert from 'node:assert/strict';
import test from 'node:test';

import { COVER_FIGURE } from '../../../../lib/cover-samples/index.ts';
import type { PhotoTemplateId } from '../../../../lib/pdf-engine/template-specs-photo.ts';
import { TEMPLATE_PREVIEW_ROLE } from '../../../../lib/role-samples/index.ts';
import { RESUME_TEMPLATES } from '../templates.ts';

// The gallery shows the templates in the order of RESUME_TEMPLATES.
const PLAIN = RESUME_TEMPLATES.filter((t) => t.category !== 'photo');
const PHOTO = RESUME_TEMPLATES.filter((t) => t.category === 'photo');

test('each cover without a photo has a figure, and each figure has a cover', () => {
  assert.deepEqual(Object.keys(COVER_FIGURE).sort(), PLAIN.map((t) => t.id).sort());
  const uses = Object.values(COVER_FIGURE);
  assert.equal(new Set(uses).size, 16);
  for (const figure of new Set(uses)) assert.ok(uses.filter((x) => x === figure).length <= 2, figure);
});

test('neighbours without a photo are different people', () => {
  PLAIN.slice(1).forEach((t, i) => assert.notEqual(COVER_FIGURE[t.id], COVER_FIGURE[PLAIN[i].id], t.id));
});

test('photo covers follow the design, and neighbours are different people', () => {
  assert.deepEqual(Object.keys(TEMPLATE_PREVIEW_ROLE).sort(), PHOTO.map((t) => t.id).sort());
  const roles = PHOTO.map((t) => TEMPLATE_PREVIEW_ROLE[t.id as PhotoTemplateId]);
  assert.deepEqual(roles, [
    'accounting', 'hr', 'marketing-content', 'it-helpdesk', 'customer-service', 'sales', 'design', 'fresh-graduate',
  ]);
  roles.slice(1).forEach((role, i) => assert.notEqual(role, roles[i], PHOTO[i + 1].id));
});
