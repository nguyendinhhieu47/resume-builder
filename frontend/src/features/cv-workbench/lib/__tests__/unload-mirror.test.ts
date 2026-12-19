import assert from 'node:assert/strict';
import test from 'node:test';
import { selectUnloadMirror } from '../unload-mirror.ts';

const older = { title: 'typed before the autosave tick' };
const live = { title: 'typed 100 ms before closing the tab' };

test('dirty CV mirrors the live state even before the autosave timer set a pending mirror', () => {
  assert.equal(selectUnloadMirror(true, null, live), live);
});

test('dirty CV mirrors the live state over an older pending snapshot', () => {
  assert.equal(selectUnloadMirror(true, older, live), live);
});

test('clean CV keeps a pending debounced snapshot', () => {
  assert.equal(selectUnloadMirror(false, older, live), older);
});

test('clean CV with nothing pending writes nothing', () => {
  assert.equal(selectUnloadMirror(false, null, live), null);
});
