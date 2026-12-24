/**
 * Three people take turns at one browser with three tabs, in a random order that a seed repeats.
 * Every text carries its author; none may end up with somebody else. Nothing is broadcast.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { memoryStorage, resolveSourceImports, skipRetryPauses, stubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';
import { stubServer } from '../../../../lib/workspace/__tests__/stub-server.ts';

resolveSourceImports();
const { openEditor } = await import('./open-editor.ts');
const { noteGuestChoice, settleGuestWork } = await import('../../../../lib/workspace/guest-handover.ts');
const { fetchWorkspaceDocuments, getLocalDocuments, isSharedPcMode, setSharedPcMode } = await import('../../../../lib/workspace-store.ts');
const { clearAllWorkspaceClientData } = await import('../../../../lib/workspace/storage.ts');
const { clearWorkspaceFor } = await import('../../../../lib/workspace/ended-workspace.ts');
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');
const { readClientUserCookie } = await import('../../../../lib/workspace/types.ts');

const PEOPLE = ['ann', 'bob', 'cem'] as const;
type Person = (typeof PEOPLE)[number];
const SEEDS = 200;
const STEPS = 40;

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
  let count = 0;

  const beGuest = () => server.signIn({ id: `guest-${++count}`, isAnonymous: true });
  const textOf = (who: Person) => `chữ của ${who} ${++count}`;
  const others = (text: string, who: Person) => PEOPLE.some((other) => other !== who && text.includes(`chữ của ${other}`));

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
    type: () => void (tab.editor && tab.editor.keepHere(tab.typist === person ? textOf(person) : tab.editor.screen())),
    save: async () => void (await tab.editor?.send()),
    persist: async () => void (await tab.editor?.ensurePersisted().catch(() => null)),
    dashboard: () => fetchWorkspaceDocuments(),
    'shared mode': () => void setSharedPcMode(!isSharedPcMode()),
    'sign in': () => {
      if (isSignedIn) return;
      const guest = readClientUserCookie();
      const kept = random(2) === 0;
      log.push(kept ? '(keep)' : '(do not keep)');
      noteGuestChoice(kept);
      if (kept && guest) server.merge(guest.id, person);
      else for (const [id, doc] of server.docs) if (doc.userId === guest?.id) server.docs.delete(id);
      server.signIn({ id: person, rememberMe: random(2) === 0 });
      settleGuestWork();
      isSignedIn = true;
    },
    // The next person begins as a guest. One who has not signed in clears their session before.
    leave: () => {
      if (!isSignedIn) clearWorkspaceFor('guest-reset');
      else if (random(2)) clearWorkspaceFor('logout');
      browser.signIn(null);
      continueAsGuest();
      isSignedIn = false;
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
    const isNew = tab.typist === person;
    if (tab.editor && isNew) assert.ok(!others(tab.editor.screen(), person), `screen of ${person}, ${where()}`);
  };

  beGuest();
  const names = Object.keys(actions);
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
