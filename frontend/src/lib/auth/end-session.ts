/**
 * Signing out. What was promised to the person but has not reached the server yet, such as a
 * delete that can still be undone, goes first: afterwards nothing can reach it any more.
 */

type Task = () => Promise<unknown> | void;

const tasks = new Set<Task>();

/** Long enough for a request, short enough for someone who is leaving. */
const LIMIT_MS = 3000;
/** Longer than the server itself waits for the backend, so that its answer still clears the cookies. */
const SIGN_OUT_MS = 8000;

/** Runs `task` before the session ends. Returns the function that takes it off again. */
export function beforeSessionEnds(task: Task): () => void {
  tasks.add(task);
  return () => void tasks.delete(task);
}

/**
 * Ends the server session, never later than `limitMs` plus `SIGN_OUT_MS`. Never rejects: offline,
 * the caller still clears what this browser holds.
 */
export async function endSession(limitMs: number = LIMIT_MS): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.allSettled([...tasks].map(async (task) => task())),
    new Promise((resolve) => (timer = setTimeout(resolve, limitMs))),
  ]);
  clearTimeout(timer);
  try {
    // Not /api/auth/logout: the refresh token's cookie is sent to this path only.
    await fetch('/api/auth/refresh', { method: 'DELETE', signal: AbortSignal.timeout(SIGN_OUT_MS) });
  } catch {
    // Offline, or no answer in time.
  }
}
