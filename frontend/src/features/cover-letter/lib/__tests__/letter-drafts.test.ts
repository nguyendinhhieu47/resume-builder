/** A draft the AI was asked for: it belongs to the letter and the person, not to the open page. */

import assert from 'node:assert/strict';
import test from 'node:test';

import type { AiFailure } from '@/features/ai-credits';
import { resolveSourceImports, stubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';
import { stubServer } from '../../../../lib/workspace/__tests__/stub-server.ts';

resolveSourceImports();
const { createLetterDrafts, letterDrafts } = await import('../letter-drafts.ts');
const { findNewLetter } = await import('../letter-opening.ts');
const { releaseLetter } = await import('../letter-lock.ts');
const { recordDocumentMoves } = await import('../../../../lib/workspace/document-moves.ts');
const { clearAllWorkspaceClientData } = await import('../../../../lib/workspace/storage.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');

type Drafts = ReturnType<typeof createLetterDrafts>;
type Session = Parameters<Drafts['run']>[0];
type Answer = Awaited<ReturnType<Parameters<Drafts['run']>[1]>>;

const personOf = (prefix: string, isGuest = false) =>
  ({ isGuest, scope: () => ({ kind: 'user', prefix, storage: null }) }) as unknown as Session['owner'];
const ann = personOf('ann');
/** The letter as somebody has it open. */
const opened = (id: string, owner = ann): Session =>
  ({ documentId: id, letter: { id }, cameFrom: undefined, owner, isOpen: true }) as unknown as Session;
/** One that is not a document yet. */
const openedNew = (id: string, owner = ann): Session => ({ ...opened(id, owner), documentId: undefined });

/** An AI that answers when told to. */
function deferred() {
  let answer: (value: Answer) => void = () => {};
  const ask = () => new Promise<Answer>((resolve) => (answer = resolve));
  return { ask, answer: (value: Answer) => answer(value) };
}
const text = (result: string): Answer => ({ ok: true, data: { result, provider: 'ezcv' } });
const written = { paragraphs: ['Một.', 'Hai.'], isShortened: false };
const unlocked = () => new Promise((resolve) => setTimeout(resolve, 10));
const failure: AiFailure = { code: 'AI_FAILED', provider: 'ezcv', resumesAt: null, credit: 'returned', seen: null };

test('with the letter still open the draft goes to whoever asked, and nothing is offered', async (t) => {
  stubBrowser(t);
  const drafts = createLetterDrafts();
  const session = opened('d1');
  const ai = deferred();
  const asked = drafts.run(session, ai.ask);
  assert.equal(drafts.get(session)?.isRunning, true);
  // Asked once at a time, also from the letter opened anew.
  assert.equal(await drafts.run(opened('d1'), () => assert.fail('asked twice')), null);
  ai.answer(text('Một.\n\nHai.'));
  assert.deepEqual(await asked, { kind: 'draft', draft: written });
  assert.equal(drafts.get(session), undefined);
});

test('a draft for a letter that was left is offered when it is opened again, and to nobody else', async (t) => {
  stubBrowser(t);
  const drafts = createLetterDrafts();
  const session = opened('d1');
  const ai = deferred();
  const asked = drafts.run(session, ai.ask);
  session.isOpen = false;
  const again = opened('d1');
  assert.equal(drafts.get(again)?.isRunning, true);
  let told = 0;
  drafts.subscribe(() => (told += 1));
  ai.answer(text('Một.\n\nHai.'));
  // Not written into the letter unasked, though the same letter is open.
  assert.equal(await asked, null);
  assert.equal(told, 1);
  assert.deepEqual(drafts.get(again), { isRunning: false, draft: written });
  assert.equal(drafts.get(opened('d2')), undefined);
  assert.equal(drafts.get(opened('d1', personOf('bob'))), undefined);
  assert.deepEqual(drafts.take(again), written);
  assert.deepEqual([drafts.get(again), drafts.take(again)], [undefined, undefined]);
});

test('it finds a letter that became a document meanwhile, or got another id', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn({ id: 'ann', rememberMe: true });
  const drafts = createLetterDrafts();
  const session = openedNew('neu');
  const ai = deferred();
  const asked = drafts.run(session, ai.ask);
  session.isOpen = false;
  // As the last save of a letter that was left says.
  Object.assign(session, { documentId: 'doc', cameFrom: 'neu', letter: { id: 'doc' } });
  recordDocumentMoves([{ id: 'doc', to: 'doc-moved', updatedAt: null }]);
  ai.answer(text('Một.\n\nHai.'));
  await asked;
  assert.deepEqual(drafts.get(opened('doc-moved'))?.draft, written);
});

test('a failure met while away waits, with what became of the credit', async (t) => {
  stubBrowser(t);
  const drafts = createLetterDrafts();
  const session = opened('d1');
  let found: (credit: 'returned') => void = () => {};
  const ai = deferred();
  const asked = drafts.run(session, ai.ask);
  session.isOpen = false;
  ai.answer({ ok: false, failure: { ...failure, credit: 'checking' }, later: new Promise((resolve) => (found = resolve)) });
  assert.equal(await asked, null);
  const again = opened('d1');
  assert.deepEqual(drafts.get(again), { isRunning: false, failure: { ...failure, credit: 'checking' }, isUnseen: true });
  found('returned');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(drafts.get(again)?.failure, failure);
  drafts.see(again);
  assert.deepEqual(drafts.get(again), { isRunning: false, failure, isUnseen: false });
  // Another AI has not refused anything.
  drafts.forgetFailure(again);
  assert.equal(drafts.get(again), undefined);
});

test('while the letter is open a failure is told at once, and an offered draft outlives it', async (t) => {
  stubBrowser(t);
  const drafts = createLetterDrafts();
  const session = opened('d1');
  const first = drafts.run(session, async () => text('Một.\n\nHai.'));
  session.isOpen = false;
  await first;
  const again = opened('d1');
  assert.deepEqual(await drafts.run(again, async () => ({ ok: false, failure })), { kind: 'failed' });
  assert.deepEqual(drafts.get(again), { isRunning: false, failure, isUnseen: false, draft: written });
  drafts.forgetFailure(again);
  assert.deepEqual([drafts.get(again)?.failure, drafts.get(again)?.draft], [undefined, written]);
  // A newer one takes its place.
  assert.deepEqual(await drafts.run(again, async () => text('Ba.')), { kind: 'draft', draft: { paragraphs: ['Ba.'], isShortened: false } });
  assert.equal(drafts.get(again), undefined);
});

test('the templates in place of an AI are nothing to offer', async (t) => {
  stubBrowser(t);
  const drafts = createLetterDrafts();
  const template = async (): Promise<Answer> => ({ ok: true, data: { result: 'I am', provider: 'builtin-ats-xyz' } });
  const session = opened('d1');
  assert.deepEqual(await drafts.run(session, template), { kind: 'template' });
  const asked = drafts.run(session, template);
  session.isOpen = false;
  assert.equal(await asked, null);
  assert.equal(drafts.get(opened('d1')), undefined);
});

test('after signing out nothing is left, and an answer on its way is dropped', async (t) => {
  stubBrowser(t);
  const drafts = createLetterDrafts();
  const guest = opened('d2', personOf('guest', true));
  const [annsAi, guestsAi] = [deferred(), deferred()];
  const session = opened('d1');
  const asked = [drafts.run(session, annsAi.ask), drafts.run(guest, guestsAi.ask)];
  drafts.clear((owner) => owner.isGuest);
  guestsAi.answer(text('Một.'));
  assert.equal(await asked[1], null);
  assert.deepEqual([drafts.get(guest), drafts.get(session)?.isRunning], [undefined, true]);
  drafts.clear();
  annsAi.answer(text('Một.'));
  assert.equal(await asked[0], null);
  assert.equal(drafts.get(session), undefined);
});

test('a new letter that was only asked a draft for is the one that opens again', async (t) => {
  const browser = stubBrowser(t);
  stubServer(browser).signIn({ id: 'ann', rememberMe: true });
  const { letter, options } = await findNewLetter('Thư');
  const session = openedNew(letter.id, options.owner);
  const asked = letterDrafts.run(session, async () => text('Một.\n\nHai.'));
  session.isOpen = false;
  releaseLetter(letter.id);
  await asked;
  await unlocked();
  const again = await findNewLetter('Thư');
  assert.equal(again.letter.id, letter.id);
  assert.deepEqual(letterDrafts.get(openedNew(letter.id, createWorkOwner()))?.draft, written);
  releaseLetter(letter.id);
  await unlocked();
  clearAllWorkspaceClientData();
  assert.notEqual((await findNewLetter('Thư')).letter.id, letter.id);
});
