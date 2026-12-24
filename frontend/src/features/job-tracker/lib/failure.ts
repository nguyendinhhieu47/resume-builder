/** Why the server did not do what was asked, as far as it changes what the person is told. */

export type Failure =
  /** No answer: the connection. */
  | 'offline'
  /** Out of service or overloaded for now. */
  | 'busy'
  /** It broke on this request. */
  | 'fault'
  /** It does not accept what was sent. */
  | 'refused'
  /** The application was deleted elsewhere. */
  | 'gone'
  | 'quota'
  | 'signedOut';

const BUSY = [429, 502, 503, 504];

export function failureOf(error: unknown): Failure {
  // By shape, not `instanceof ApiError`: this folder does not load the API client.
  const { status, code, name } = (error ?? {}) as { status?: unknown; code?: unknown; name?: unknown };
  if (typeof status !== 'number') {
    return error instanceof TypeError || name === 'AbortError' || name === 'TimeoutError' ? 'offline' : 'fault';
  }
  if (status === 401) return 'signedOut';
  if (status === 403 && code === 'GUEST_QUOTA_EXCEEDED') return 'quota';
  // Another 404 means that the CV or letter to attach is missing.
  if (status === 404 && code === 'NOT_FOUND') return 'gone';
  if (BUSY.includes(status)) return 'busy';
  return status >= 500 ? 'fault' : 'refused';
}
