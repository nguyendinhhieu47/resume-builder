import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BLANK_CV,
  createInitialHistoryState,
  cvHistoryReducer,
} from '../cv-history-reducer.ts';
import {
  patchSectionItemById,
  prependSectionItem,
  removeSectionItemById,
  toggleSectionItemHiddenById,
} from '../cv-collection-mutators.ts';
import { resolvePdfPalette } from '../../../../lib/pdf-engine/pdf-theme.ts';

test('cvHistoryReducer tracks dirty flag, undo, redo, and markSaved cleanly', () => {
  let state = createInitialHistoryState(BLANK_CV);
  state = cvHistoryReducer(state, { __op: 'hydrate' });
  assert.equal(state.hydrated, true);
  assert.equal(state.dirty, false);

  state = cvHistoryReducer(state, (prev) => ({
    ...prev,
    title: 'Senior Go Engineer CV',
  }));
  assert.equal(state.current.title, 'Senior Go Engineer CV');
  assert.equal(state.past.length, 1);
  assert.equal(state.dirty, true);

  state = cvHistoryReducer(state, { __op: 'undo' });
  assert.equal(state.current.title, 'Untitled Resume');
  assert.equal(state.future.length, 1);

  state = cvHistoryReducer(state, { __op: 'redo' });
  assert.equal(state.current.title, 'Senior Go Engineer CV');

  state = cvHistoryReducer(state, { __op: 'markSaved' });
  assert.equal(state.dirty, false);
});

test('collection mutators prepend, patch, toggle visibility, and remove immutably', () => {
  const withExp = prependSectionItem(BLANK_CV, 'experience', {
    id: 'exp-1',
    company: 'Kassa',
    position: 'Staff Engineer',
    location: 'HCMC',
    startDate: '2024-01',
    endDate: null,
    isCurrentRole: true,
    hidden: false,
    highlights: ['Built WASM PDF engine'],
  });
  assert.equal(withExp.content.experience.length, 1);
  assert.equal(BLANK_CV.content.experience.length, 0);

  const patched = patchSectionItemById(withExp, 'experience', 'exp-1', {
    position: 'Principal Engineer',
  });
  assert.equal(patched.content.experience[0]?.position, 'Principal Engineer');

  const hidden = toggleSectionItemHiddenById(patched, 'experience', 'exp-1');
  assert.equal(hidden.content.experience[0]?.hidden, true);

  const removed = removeSectionItemById(hidden, 'experience', 'exp-1');
  assert.equal(removed.content.experience.length, 0);
});

test('resolvePdfPalette applies custom hex override and preserves terminal-noir dark surface', () => {
  const noirCustom = resolvePdfPalette('terminal-noir', '#ef4444');
  assert.equal(noirCustom.pageBg, '#0a0f18');
  assert.equal(noirCustom.secTitleInk, '#ef4444');

  const invalidHex = resolvePdfPalette('harvard-ats-clean', 'javascript:alert(1)');
  assert.equal(invalidHex.nameInk, '#111827');
});
