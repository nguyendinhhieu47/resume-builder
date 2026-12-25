/**
 * Three people take turns at one browser with three tabs, in a random order that a seed repeats.
 * Every text carries its author; none may end up with somebody else, and none that was kept may
 * be lost while its author is here. Nothing is broadcast. The first person has data from before
 * guests were counted, tabs start at the same moment, and the browser is nearly full at times.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { interrupt, limitRoom, memoryStorage, resolveSourceImports, skipRetryPauses, stubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';
import { stubServer } from '../../../../lib/workspace/__tests__/stub-server.ts';

resolveSourceImports();
const { openEditor } = await import('./open-editor.ts');
const { noteGuestChoice, settleGuestWork } = await import('../../../../lib/workspace/guest-handover.ts');
const { fetchWorkspaceDocuments, getLocalDocuments, isSharedPcMode, resolveMigratedDocumentId, setSharedPcMode } = await import('../../../../lib/workspace-store.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');
const { clearAllWorkspaceClientData, getGuestScope } = await import('../../../../lib/workspace/storage.ts');
const { clearWorkspaceFor } = await import('../../../../lib/workspace/ended-workspace.ts');
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');
const { readClientUserCookie } = await import('../../../../lib/workspace/types.ts');

const PEOPLE = ['ann', 'bob', 'cem'] as const;
type Person = (typeof PEOPLE)[number];
const SEEDS = 400;
const STEPS = 80;

/** Mulberry32. */
function randomOf(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) % below;
  };
}

async function play(t: Parameters<typeof stubBrowser>[0], seed: number) {
  const random = randomOf(seed);
  const browser = stubBrowser(t);
  const server = stubServer(browser);
  continueAsGuest();
  clearAllWorkspaceClientData();
  const tabs = [browser.session, memoryStorage(), memoryStorage()].map((session) => ({
    session,
    editor: null as Awaited<ReturnType<typeof openEditor>> | null,
    typist: null as Person | null,
  }));
  const log: string[] = [];
  let tab = tabs[0];
  let person: Person = 'ann';
  let isSignedIn = false;
  /** Work was kept that neither fits into the account nor leaves room for a note of whose it is. */
  let isUnnoted = false;
  let count = 0;

  const beGuest = () => server.signIn({ id: `guest-${++count}`, isAnonymous: true });
  const textOf = (who: Person) => `chữ của ${who} ${++count}.`;
  const others = (text: string, who: Person) => PEOPLE.some((other) => other !== who && text.includes(`chữ của ${other}`));

  /** The last text the browser took, by document. What is written without one has only the draft. */
  const kept = new Map<string, string>();
  const keep = ({ session, screen }: Awaited<ReturnType<typeof openEditor>>) => {
    const now = resolveMigratedDocumentId(session.documentId ?? session.cv.id);
    for (const known of [...kept.keys()]) if (resolveMigratedDocumentId(known) === now) kept.delete(known);
    if (session.documentId) kept.set(now, screen());
  };
  /** Every CV in the browser and on the server. */
  const stored = () =>
    [browser.local, ...tabs.map(({ session }) => session)]
      .flatMap((area) => Array.from({ length: area.length }, (_, index) => area.key(index)!)
        .filter((key) => /:(documents|active_draft)_v1(#kept\d*)?$/.test(key)).map((key) => area.getItem(key)))
      .join() + JSON.stringify([...server.docs.values()]);
  let makeRoom: Array<() => void> = [];

  const actions: Record<string, () => Promise<unknown> | void> = {
    'other tab': () => {
      tab = tabs[random(tabs.length)];
      browser.session = tab.session;
      settleGuestWork();
    },
    open: async () => {
      const mine = getLocalDocuments();
      tab.editor = await openEditor(random(2) && mine.length ? mine[random(mine.length)].id : undefined);
      tab.typist = person;
    },
    // What was typed in a tab is its author's, whoever makes the tab write it again.
    type: () => {
      if (!tab.editor) return;
      const isAuthor = tab.typist === person;
      const [isKept] = tab.editor.keepHere(isAuthor ? textOf(person) : tab.editor.screen());
      if (isAuthor && isKept) keep(tab.editor);
    },
    save: async () => {
      // Of two tabs with the same document, the one that wrote last counts.
      if (!tab.editor?.session.dirty) return;
      await tab.editor.send();
      if (tab.typist === person && stored().includes(tab.editor.screen())) keep(tab.editor);
    },
    persist: async () => {
      const isNew = tab.editor && !tab.editor.session.documentId;
      const id = await tab.editor?.ensurePersisted().catch(() => null);
      if (id && isNew && tab.typist === person) keep(tab.editor!);
    },
    'nearly full': () => {
      const isFull = makeRoom.length > 0;
      while (makeRoom.length) makeRoom.pop()!();
      if (!isFull) makeRoom = [browser.local, tab.session].map((area) => limitRoom(area, random(300)));
    },
    'two tabs start': () => {
      const owners: ReturnType<typeof createWorkOwner>[] = [];
      const start = () => {
        settleGuestWork();
        owners.push(createWorkOwner());
      };
      if (!interrupt(browser.local, random(12), start, start)) start();
      assert.deepEqual(owners.map((owner) => owner.access()), ['open', 'open'], `seed ${seed}: ${log.join(', ')}`);
    },
    dashboard: () => fetchWorkspaceDocuments(),
    'shared mode': () => void setSharedPcMode(!isSharedPcMode()),
    'sign in': () => {
      if (isSignedIn) return;
      const guest = readClientUserCookie();
      const isKept = random(2) === 0;
      log.push(isKept ? '(keep)' : '(do not keep)');
      if (!isKept) kept.clear();
      noteGuestChoice(isKept);
      if (isKept && guest) server.merge(guest.id, person);
      else for (const [id, doc] of server.docs) if (doc.userId === guest?.id) server.docs.delete(id);
      server.signIn({ id: person, rememberMe: random(2) === 0 });
      const { prefix } = getGuestScope();
      settleGuestWork();
      isUnnoted = isKept && getGuestScope().prefix === prefix;
      isSignedIn = true;
    },
    // The next person begins as a guest. One who has not signed in clears their session before.
    leave: () => {
      if (!isSignedIn) clearWorkspaceFor('guest-reset');
      // Unnoted, nobody can know later whose it is. This is the one case that is left open.
      else if (random(2) || isUnnoted) clearWorkspaceFor('logout');
      isUnnoted = false;
      browser.signIn(null);
      continueAsGuest();
      isSignedIn = false;
      kept.clear();
      person = PEOPLE[random(PEOPLE.length)];
      log.push(`(${person} comes)`);
      beGuest();
    },
  };

  const check = () => {
    const where = () => `seed ${seed}: ${log.join(', ')}`;
    for (const area of [browser.local, ...tabs.map(({ session }) => session)]) {
      for (let index = 0; index < area.length; index++) {
        const key = area.key(index)!;
        const owner = PEOPLE.find((who) => key.startsWith(`ezcv_user:${who}:`));
        if (owner) assert.ok(!others(area.getItem(key)!, owner), `${key} of ${where()}`);
      }
    }
    for (const doc of server.docs.values()) {
      const owner = PEOPLE.find((who) => who === doc.userId);
      if (owner) assert.ok(!others(JSON.stringify(doc), owner), `account ${owner} of ${where()}`);
    }
    assert.ok(!others(JSON.stringify(getLocalDocuments()), person), `list of ${person}, ${where()}`);
    const now = stored();
    for (const text of kept.values()) assert.ok(now.includes(text), `"${text}" is lost, ${where()}`);
    const isNew = tab.typist === person;
    if (tab.editor && isNew) assert.ok(!others(tab.editor.screen(), person), `screen of ${person}, ${where()}`);
  };

  // From before guests were counted, in the browser and in a tab of a shared computer.
  for (const area of [browser.local, tabs[1].session]) {
    const draft = { id: 'mau', title: 'CV', templateId: 't', content: { personalInfo: { fullName: textOf(person) } }, unsent: true, serverUpdatedAt: null };
    area.setItem('ezcv_guest:active_draft_v1', JSON.stringify(draft));
  }
  if (seed % 2) tabs[1].session.setItem('ezcv_shared_pc_mode', '1');
  else tabs[1].session.clear();
  beGuest();
  const names = [...Object.keys(actions), 'open', 'type', 'type', 'persist', 'nearly full'];
  for (let step = 0; step < STEPS; step++) {
    const name = names[random(names.length)];
    log.push(name);
    await actions[name]();
    check();
  }
}

test('whoever takes turns at one browser, no text ends up with another person', async (t) => {
  skipRetryPauses(t);
  for (let seed = 1; seed <= SEEDS; seed++) await play(t, seed);
});
