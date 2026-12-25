interface Options {
  /** Whether a text field of the editor has the focus. */
  isTyping: () => boolean;
  onChange: (isHeld: boolean) => void;
  /** Runs something in a task of its own: after the click that ends the current press. */
  later: (run: () => void) => void;
}

/**
 * Below 900px the bottom bar is away while someone types. Pressing a button takes the focus from
 * the field when the press starts; the bar coming back then would push the button away from under
 * the pointer, and its click would be lost. So the frame holds still until the press is over.
 */
export function createPressHold({ isTyping, onChange, later }: Options) {
  let isHeld = false;
  let presses = 0;

  return {
    start: () => {
      presses += 1;
      if (isHeld || !isTyping()) return;
      isHeld = true;
      onChange(true);
    },
    end: () => {
      const ended = presses;
      later(() => {
        // A tap has its mouse events after the finger is up: they are the same press.
        if (!isHeld || presses !== ended) return;
        isHeld = false;
        onChange(false);
      });
    },
  };
}
