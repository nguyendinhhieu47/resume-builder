/**
 * @file chat-turns.ts
 * @description Which AI answer is on its way. A stopped one can end after the next has started
 * and must then leave the chat alone.
 */

export interface ChatTurns {
  start: () => AbortController;
  isRunning: () => boolean;
  stop: () => void;
  /** Returns false when this turn was stopped: another one may be running by now. */
  finish: (turn: AbortController) => boolean;
}

export function createChatTurns(): ChatTurns {
  let current: AbortController | null = null;
  return {
    start: () => (current = new AbortController()),
    isRunning: () => current !== null,
    stop: () => {
      current?.abort();
      current = null;
    },
    finish: (turn) => {
      if (current !== turn) return false;
      current = null;
      return true;
    },
  };
}
