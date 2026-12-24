/**
 * The answers to some requests of a guest set the session's cookies: a new guest's, and also the
 * refusal of a refresh, which clears them. One that comes after the answer to a sign-in would take
 * the new session away, so a sign-in lets them end first, in this tab and in the others. A browser
 * without Web Locks only knows about its own tab.
 */

const LOCK = 'ezcv-guest-session';
/** Such an answer takes a moment. Whoever signs in waits no longer when the server hangs. */
const LIMIT_MS = 5000;

const running = new Set<Promise<unknown>>();
const webLocks = () => (typeof navigator === 'undefined' ? undefined : navigator.locks);

/**
 * Runs a request of a guest that can change the session's cookies. `isAlone`: after those of the
 * other tabs, so that it can see first what they changed.
 */
export async function asGuestRequest<T>(request: () => Promise<T>, { isAlone = false } = {}): Promise<T> {
  const locks = webLocks();
  const answer = locks ? locks.request(LOCK, { mode: isAlone ? 'exclusive' : 'shared' }, request) : request();
  const ended = answer.then(
    () => {},
    () => {},
  );
  running.add(ended);
  void ended.then(() => running.delete(ended));
  return answer;
}

/** Call it before signing in, once no new ones start (`isSigningIn`). */
export async function guestRequestsDone(limitMs: number = LIMIT_MS): Promise<void> {
  const locks = webLocks();
  if (locks) {
    await locks.request(LOCK, { signal: AbortSignal.timeout(limitMs) }, () => {}).catch(() => {});
    return;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([Promise.all(running), new Promise((resolve) => (timer = setTimeout(resolve, limitMs)))]);
  clearTimeout(timer);
}
