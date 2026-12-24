import assert from 'node:assert/strict';
import test from 'node:test';
import { fitText, isNearEnd, mentionAt, mentionsFor, parseMessage } from '../chat-text.ts';

test('a mention is being typed only right after an @ that starts a word', () => {
  assert.deepEqual(mentionAt('sửa @exp', 8), { start: 4, query: 'exp' });
  assert.deepEqual(mentionAt('@', 1), { start: 0, query: '' });
  assert.equal(mentionAt('a@exp', 5), null);
  assert.equal(mentionAt('@exp xong', 9), null);
  assert.deepEqual(mentionAt('@Exp xong', 4), { start: 0, query: 'exp' });
});

test('the menu offers what the word can become, and nothing once it is finished', () => {
  assert.deepEqual(mentionsFor('e'), ['experience', 'education']);
  assert.deepEqual(mentionsFor('skills'), []);
  assert.deepEqual(mentionsFor('zz'), []);
});

test('text over the limit is cut and says so', () => {
  assert.deepEqual(fitText('abc', 5), { text: 'abc', isCut: false });
  assert.deepEqual(fitText('abcdef', 5), { text: 'abcde', isCut: true });
  assert.equal(fitText('abcd😀', 5).text, 'abcd'); // Not half of the emoji.
  assert.equal(fitText('abXYZcd', 5, 5).text, 'abXcd');
});

test('a reader near the end follows, one who scrolled up is left alone', () => {
  assert.equal(isNearEnd({ scrollTop: 560, clientHeight: 400, scrollHeight: 1000 }), true);
  assert.equal(isNearEnd({ scrollTop: 300, clientHeight: 400, scrollHeight: 1000 }), false);
});

test('bold, code, quotes, tips and known mentions are recognised; the rest stays text', () => {
  assert.deepEqual(parseMessage('Xem **Tóm tắt** và `fontSize`\n> trích\n_Mẹo: chọn **Gemini**_'), [
    { kind: 'text', parts: [{ kind: 'text', text: 'Xem ' }, { kind: 'bold', text: 'Tóm tắt' }, { kind: 'text', text: ' và ' }, { kind: 'code', text: 'fontSize' }] },
    { kind: 'quote', parts: [{ kind: 'text', text: 'trích' }] },
    { kind: 'note', parts: [{ kind: 'text', text: 'Mẹo: chọn ' }, { kind: 'bold', text: 'Gemini' }] },
  ]);
  assert.deepEqual(parseMessage('sửa @skills, gửi a@experience.com @ai **dở')[0].parts, [
    { kind: 'text', text: 'sửa ' }, { kind: 'mention', text: '@skills' }, { kind: 'text', text: ', gửi a@experience.com @ai **dở' },
  ]);
});
