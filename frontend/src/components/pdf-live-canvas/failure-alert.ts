/**
 * @file failure-alert.ts
 * @description When a failed preview is announced: the first time, and after a retry that did not
 * help. Not after every change of the document, which tries again by itself.
 */

export interface FailureAlert {
  /** Failures in a row so far. */
  count: number;
  isRetrying: boolean;
  /** Goes up by one for each announcement. */
  alerts: number;
}

export const NO_FAILURE: FailureAlert = { count: 0, isRetrying: false, alerts: 0 };

export function afterRetry(state: FailureAlert): FailureAlert {
  return { ...state, isRetrying: true };
}

export function afterCount(state: FailureAlert, count: number): FailureAlert {
  const isNews = count > 0 && (state.count === 0 || state.isRetrying);
  return { count, isRetrying: false, alerts: state.alerts + (isNews ? 1 : 0) };
}
