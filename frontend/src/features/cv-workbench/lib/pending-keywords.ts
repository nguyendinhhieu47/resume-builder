type Texts = Readonly<Record<string, string>>;

type Add = (entryId: string, keyword: string) => void;

export type PendingKeywords = ReturnType<typeof createPendingKeywords>;

interface Options {
  add: Add;
  onChange: (texts: Texts) => void;
  /** Runs something in a task of its own: after the click that ends the current press. */
  later: (run: () => void) => void;
}

/**
 * The text typed into each entry's "add a keyword" field and not added yet. Leaving the field adds
 * it. When depends on where the user presses:
 *
 * - In the panel, after the click. The list of keywords grows, and would push the button being
 *   pressed away from under the pointer.
 * - Elsewhere, before the click. Undo in the toolbar must find the keyword as the last edit, or it
 *   reverts the one before, and the keyword coming after that leaves nothing to redo.
 */
export function createPendingKeywords({ add, onChange, later }: Options) {
  let addKeyword = add;
  let texts: Texts = {};
  let press: 'none' | 'panel' | 'elsewhere' = 'none';
  /** Entries whose field was left during a press in the panel. */
  const waiting = new Set<string>();

  const setText = (entryId: string, text: string) => {
    texts = { ...texts, [entryId]: text };
    onChange(texts);
  };

  /** Empties the field first, so that no second way out adds the same text again. */
  const addPending = (entryId: string) => {
    const keyword = texts[entryId]?.trim();
    if (!keyword) return;
    setText(entryId, '');
    addKeyword(entryId, keyword);
  };

  const addAll = () => Object.keys(texts).forEach(addPending);

  const addWaiting = () => {
    // A tap has its mouse events, and with them the blur, after the finger is up.
    if (press !== 'none') return;
    const left = [...waiting];
    waiting.clear();
    left.forEach(addPending);
  };

  return {
    /** For a component, whose `add` changes with each render. */
    setAdd: (latest: Add) => {
      addKeyword = latest;
    },
    setText,
    add: addPending,
    addAll,
    /** Throws the texts away: the work they belong to was cleared from this browser. */
    forget: () => {
      waiting.clear();
      texts = {};
      onChange(texts);
    },
    leave: (entryId: string) => {
      if (press === 'panel') waiting.add(entryId);
      else addPending(entryId);
    },
    pressStart: (isInPanel: boolean) => {
      press = isInPanel ? 'panel' : 'elsewhere';
    },
    pressEnd: () => {
      // Not left to the blur: a long touch clicks without one.
      if (press === 'elsewhere') addAll();
      press = 'none';
      later(addWaiting);
    },
    /** The press became something else, such as scrolling; no click follows. */
    pressCancel: () => {
      press = 'none';
      later(addWaiting);
    },
  };
}
