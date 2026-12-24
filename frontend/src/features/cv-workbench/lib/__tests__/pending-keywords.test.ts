import assert from 'node:assert/strict';
import test from 'node:test';

import type { CvDetail } from '../../../../contracts/cv.contract.ts';
import { BLANK_CV, createInitialHistoryState, cvHistoryReducer, type CvHistoryAction } from '../cv-history-reducer.ts';
import { createPendingKeywords } from '../pending-keywords.ts';

/** A CV with an earlier edit (the title) and a keyword typed but not added. */
function setUp() {
  const cv: CvDetail = {
    ...BLANK_CV,
    title: 'Before',
    content: { ...BLANK_CV.content, skills: [{ id: 's', name: 'S', category: '', keywords: [], hidden: false }] },
  };
  let state = createInitialHistoryState(cv);
  const dispatch = (action: CvHistoryAction) => {
    state = cvHistoryReducer(state, action);
  };
  let tasks: Array<() => void> = [];
  const added: string[] = [];
  const pending = createPendingKeywords({
    add: (id, keyword) => {
      added.push(keyword);
      dispatch((prev) => ({
        ...prev,
        content: {
          ...prev.content,
          skills: prev.content.skills.map((item) =>
            item.id === id ? { ...item, keywords: [...item.keywords, keyword] } : item,
          ),
        },
      }));
    },
    onChange: () => {},
    later: (run) => tasks.push(run),
  });
  dispatch((prev) => ({ ...prev, title: 'Edited' }));
  pending.setText('s', ' Kw ');
  return {
    pending,
    added,
    undo: () => dispatch({ __op: 'undo' }),
    redo: () => dispatch({ __op: 'redo' }),
    now: () => [state.current.title, ...state.current.content.skills[0].keywords],
    /** The tasks the browser runs after the event. */
    settle: () => {
      const due = tasks;
      tasks = [];
      due.forEach((run) => run());
    },
  };
}
type Setup = ReturnType<typeof setUp>;

/** The events of a press, in the order browsers send them. */
const PRESSES = {
  'a mouse press': ({ pending, settle }: Setup, isInPanel: boolean, click: () => void) => {
    pending.pressStart(isInPanel);
    pending.leave('s');
    settle();
    pending.pressEnd();
    click();
    settle();
  },
  // The field is left only after the finger is up.
  'a tap': ({ pending, settle }: Setup, isInPanel: boolean, click: () => void) => {
    pending.pressStart(isInPanel);
    pending.pressEnd();
    settle();
    pending.pressStart(isInPanel);
    pending.leave('s');
    pending.pressEnd();
    click();
    settle();
  },
  // The browser sends no mouse events, so the field is not left; React Aria makes the click.
  'a long touch': ({ pending, settle }: Setup, isInPanel: boolean, click: () => void) => {
    pending.pressStart(isInPanel);
    pending.pressEnd();
    settle();
    click();
  },
};

for (const [name, press] of Object.entries(PRESSES)) {
  test(`${name} on Undo takes back the keyword only, and Redo returns it`, () => {
    const setup = setUp();
    press(setup, false, setup.undo);
    assert.deepEqual(setup.now(), ['Edited']);
    setup.redo();
    assert.deepEqual(setup.now(), ['Edited', 'Kw']);
    assert.deepEqual(setup.added, ['Kw']);
  });
}

for (const name of ['a mouse press', 'a tap'] as const) {
  test(`${name} in the panel clicks before the keyword moves anything`, () => {
    const setup = setUp();
    PRESSES[name](setup, true, () => assert.deepEqual(setup.added, []));
    assert.deepEqual(setup.added, ['Kw']);
  });

  test(`${name} that closes the form adds the keyword once`, () => {
    const setup = setUp();
    PRESSES[name](setup, true, setup.pending.addAll);
    assert.deepEqual(setup.added, ['Kw']);
  });
}

test('leaving by Tab, or adding with Enter and then leaving, adds once and at once', () => {
  const byTab = setUp();
  byTab.pending.leave('s');
  assert.deepEqual(byTab.added, ['Kw']);

  const byEnter = setUp();
  byEnter.pending.add('s');
  byEnter.pending.leave('s');
  assert.deepEqual(byEnter.added, ['Kw']);
});

test('a press in the field itself adds nothing', () => {
  const { pending, settle, added } = setUp();
  pending.pressStart(true);
  pending.pressEnd();
  settle();
  assert.deepEqual(added, []);
});

test('a swipe elsewhere, cancelled when it turns into scrolling, leaves the text in its field', () => {
  const { pending, settle, added } = setUp();
  pending.pressStart(false);
  pending.pressCancel();
  settle();
  assert.deepEqual(added, []);
});

test('a press in the panel that is cancelled still adds the keyword of the field it left', () => {
  const { pending, settle, added } = setUp();
  pending.pressStart(true);
  pending.leave('s');
  pending.pressCancel();
  settle();
  assert.deepEqual(added, ['Kw']);
});
