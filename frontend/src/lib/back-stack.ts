/**
 * @file back-stack.ts
 * @description Lets the browser's Back close what lies on top of a page, instead of leaving the
 * page. Each open layer has an entry of its own in the history, with the address of the page, as
 * the panels of the CV builder have.
 */

type History = Pick<globalThis.History, 'pushState' | 'go' | 'state'>;

const KEY = '__ezcvLayer';

const layerOf = (state: unknown): unknown =>
  typeof state === 'object' && state !== null ? (state as Record<string, unknown>)[KEY] : undefined;

/** Whether the entry the tab is on belongs to a layer: a page opened from it takes its place. */
export const isBackEntry = (state: unknown): boolean => layerOf(state) !== undefined;

interface Layer {
  id: string;
  isOpen: boolean;
  onBack: () => void;
}

export function createBackStack(history: History, onPop: (listener: () => void) => void) {
  /** Those with an entry in the history, the topmost last. */
  let layers: Layer[] = [];
  let isListening = false;
  let isSettling = false;

  // The router keeps its own values in the state of an entry.
  const pushEntry = ({ id }: Layer) =>
    history.pushState({ ...(history.state as object | null), [KEY]: id }, '');

  const handlePop = () => {
    const top = layers.findLast(({ isOpen }) => isOpen);
    const now = layerOf(history.state);
    if (!top || now === top.id) return;
    layers = layers.slice(0, layers.findIndex(({ id }) => id === now) + 1);
    // Whether it closes is for the layer to say: until then it is still open.
    layers.push(top);
    pushEntry(top);
    top.onBack();
  };

  /** Removes the entries of closed layers, unless the tab has moved on from them. */
  const settle = () => {
    isSettling = false;
    const count = layers.length - 1 - layers.findLastIndex(({ isOpen }) => isOpen);
    if (count === 0) return;
    const isHere = layerOf(history.state) === layers.at(-1)?.id;
    layers = layers.slice(0, -count);
    if (isHere) history.go(-count);
  };

  return {
    /** `onBack` closes the layer, or leaves it open to ask first. Returns what to call once it is closed. */
    open(onBack: () => void): () => void {
      if (!isListening) onPop(handlePop);
      isListening = true;

      const last = layers.at(-1);
      let layer: Layer;
      if (last && !last.isOpen && layerOf(history.state) === last.id) {
        // Closed in this very moment: the new one takes over its entry.
        layer = { ...last, isOpen: true, onBack };
        layers[layers.length - 1] = layer;
      } else {
        layer = { id: crypto.randomUUID(), isOpen: true, onBack };
        layers.push(layer);
        pushEntry(layer);
      }
      return () => {
        layer.isOpen = false;
        if (isSettling) return;
        isSettling = true;
        // Not at once: what closes together goes together.
        setTimeout(settle, 0);
      };
    },
  };
}

let shared: ReturnType<typeof createBackStack> | undefined;

/** The one of this tab. */
export const backStack = () =>
  (shared ??= createBackStack(window.history, (listener) => window.addEventListener('popstate', listener)));
