import assert from 'node:assert/strict';
import test from 'node:test';
import { CvContentSchema, DesignConfigSchema, type CvDetail } from '../../../../contracts/cv.contract.ts';
import {
  createWriteLog,
  documentFingerprint,
  isNewerTimestamp,
  lastSeenServerVersion,
  rememberServerVersion,
} from '../document-sync.ts';

const doc = (over: object = {}) =>
  ({
    title: 'CV',
    templateId: 't',
    designConfig: { fontSize: 10, accent: 'x' },
    content: { personalInfo: { fullName: 'A', email: 'a@b.c' }, skills: [{ id: '1', name: 'Go' }] },
    ...over,
  }) as unknown as CvDetail;

test('the fingerprint survives the server: key order, trimmed title, dropped undefined', () => {
  const fromServer = doc({
    title: 'CV',
    designConfig: { accent: 'x', fontSize: 10 },
    content: { skills: [{ name: 'Go', id: '1' }], personalInfo: { email: 'a@b.c', fullName: 'A' } },
  });
  assert.equal(documentFingerprint(doc({ title: ' CV ' })), documentFingerprint(fromServer));
  assert.equal(
    documentFingerprint(doc({ designConfig: undefined })),
    documentFingerprint(doc({ designConfig: {} }))
  );
});

test('what the contract fills in for a missing part is no change', () => {
  const stored = {
    title: 'CV',
    templateId: 't',
    designConfig: { primaryColor: '#123456' },
    content: {
      personalInfo: { fullName: 'A', title: '', email: 'a@b.co', location: '' },
      experience: [], education: [], skills: [], projects: [],
    },
  } as unknown as CvDetail;
  const opened = {
    ...stored,
    designConfig: DesignConfigSchema.parse(stored.designConfig),
    content: CvContentSchema.parse(stored.content),
  };
  assert.notDeepEqual(opened.content, stored.content);
  assert.equal(documentFingerprint(opened), documentFingerprint(stored));
  const edited = { ...opened, content: { ...opened.content, awards: [{ id: '1', title: 'Giải' }] } };
  assert.notEqual(documentFingerprint(edited as unknown as CvDetail), documentFingerprint(stored));
});

test('any edit changes the fingerprint', () => {
  const base = documentFingerprint(doc());
  for (const over of [
    { title: 'CV 2' },
    { templateId: 'u' },
    { designConfig: { fontSize: 11, accent: 'x' } },
    { content: { personalInfo: { fullName: 'B' } } },
  ]) {
    assert.notEqual(documentFingerprint(doc(over)), base);
  }
});

test('the write log knows our own writes until a later one is confirmed', () => {
  const log = createWriteLog();
  log.sent('s1');
  assert.equal(log.has('s1'), true);
  assert.deepEqual(log.pending(), ['s1']);
  log.lost('s1');
  assert.deepEqual(log.pending(), ['s1']);

  log.sent('s2');
  log.confirmed('s2');
  // The next edits start from it.
  assert.deepEqual(log.pending(), ['s2']);
  assert.equal(log.has('s1'), false);
  // Another request of ours may still be judged against the confirmed one.
  assert.equal(log.has('s2'), true);
  assert.equal(log.has('agent'), false);
});

test('a refused write is forgotten; one still in flight outlives a confirmation', () => {
  const log = createWriteLog();
  log.sent('a');
  log.sent('b');
  log.refused('a');
  assert.equal(log.has('a'), false);
  log.sent('c');
  log.confirmed('b');
  assert.deepEqual(log.pending(), ['b', 'c']);
});

test('the content a CV was opened with is known, and earlier writes can still land', () => {
  const log = createWriteLog();
  log.restore(['lost']);
  log.opened('server');
  assert.deepEqual([log.has('server'), log.isConfirmed('server'), log.has('lost')], [true, true, true]);
});

test('isNewerTimestamp treats unknown values as older', () => {
  const t0 = '2026-12-01T00:00:00Z';
  const t1 = '2026-12-01T00:00:00.500Z';
  assert.equal(isNewerTimestamp(t1, t0), true);
  assert.equal(isNewerTimestamp(t0, t1), false);
  assert.equal(isNewerTimestamp(t0, null), true);
  assert.equal(isNewerTimestamp('bad', t0), false);
});

test('a long time offline does not grow the write log without end', () => {
  const log = createWriteLog();
  for (let i = 0; i < 100; i++) {
    log.sent(`w${i}`);
    log.lost(`w${i}`);
  }
  assert.equal(log.pending().length, 20);
  assert.equal(log.has('w99'), true);
  assert.equal(log.has('w0'), false);
});

test('the newest server version seen in this tab never goes back', () => {
  assert.equal(lastSeenServerVersion('d'), null);
  rememberServerVersion('d', '2026-12-02T00:00:00Z');
  rememberServerVersion('d', '2026-12-01T00:00:00Z');
  assert.equal(lastSeenServerVersion('d'), '2026-12-02T00:00:00Z');
});

test('only the last write the server confirmed counts as confirmed', () => {
  const log = createWriteLog();
  log.sent('a');
  assert.equal(log.isConfirmed('a'), false);
  log.confirmed('a');
  assert.equal(log.isConfirmed('a'), true);
  log.sent('b');
  assert.equal(log.isConfirmed('b'), false);
  log.confirmed('b');
  assert.equal(log.isConfirmed('a'), false);
});

test('writes left open by the last visit count as ours until a later one is confirmed', () => {
  const log = createWriteLog();
  log.restore(['old']);
  assert.equal(log.has('old'), true);
  assert.deepEqual(log.pending(), ['old']);
  log.sent('new');
  log.confirmed('new');
  assert.equal(log.has('old'), false);
});
