/**
 * Lets many components share one set of listeners: `start` runs for the first subscriber and what
 * it returns for the last one to leave.
 */
export function sharedSubscription(start: () => () => void): () => () => void {
  let subscribers = 0;
  let stop = () => {};
  return () => {
    if (subscribers++ === 0) stop = start();
    let isLeft = false;
    return () => {
      if (isLeft) return;
      isLeft = true;
      if (--subscribers === 0) stop();
    };
  };
}
