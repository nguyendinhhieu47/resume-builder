/**
 * Tells the other tabs that a delete was taken back. One that is deleting the same item gives up
 * its own then: whoever undoes it wants it to stay.
 */

const CHANNEL = 'ezcv_application_undone';

export interface UndoNews {
  tell: (id: string) => void;
  close: () => void;
}

export function openUndoNews(onUndone: (id: string) => void): UndoNews {
  // Without channels each tab goes on by itself.
  if (typeof BroadcastChannel === 'undefined') return { tell: () => {}, close: () => {} };
  // It does not hear itself.
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = ({ data }: MessageEvent<unknown>) => {
    if (typeof data === 'string') onUndone(data);
  };
  let isOpen = true;
  return {
    tell: (id) => {
      if (isOpen) channel.postMessage(id);
    },
    close: () => {
      isOpen = false;
      channel.close();
    },
  };
}
