import type { CvDetail } from '@/contracts/cv.contract';

export const MAX_HISTORY_STEPS = 200;
export const COALESCE_WINDOW_MS = 700;

export const BLANK_CV: CvDetail = {
  id: '00000000-0000-0000-0000-000000000001',
  title: 'Untitled Resume',
  slug: 'untitled-resume',
  templateId: 'harvard-ats-clean',
  status: 'draft',
  atsScore: 0,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  content: {
    personalInfo: {
      fullName: '',
      title: '',
      email: '',
      phone: '',
      location: '',
      website: '',
      linkedin: '',
      github: '',
      summary: '',
      objective: '',
    },
    profiles: [],
    experience: [],
    education: [],
    skills: [],
    projects: [],
    certifications: [],
    awards: [],
    interests: [],
    volunteer: [],
    references: [],
  },
};

export interface CvHistoryState {
  current: CvDetail;
  past: CvDetail[];
  future: CvDetail[];
  hydrated: boolean;
  dirty: boolean;
  lastCoalesceKey?: string | null;
  lastCoalesceAt?: number;
}

export type CvHistoryAction =
  | CvDetail
  | ((prev: CvDetail) => CvDetail)
  | { __op: 'undo' }
  | { __op: 'redo' }
  /**
   * Takes one step back out and keeps later edits. `before` is the CV that step changed; `otherwise`
   * reverts the step by itself, and returns the same CV when the step is undone already.
   */
  | { __op: 'undoStep'; before: CvDetail; otherwise: (prev: CvDetail) => CvDetail }
  | { __op: 'hydrate'; cv?: CvDetail; dirty?: boolean }
  | { __op: 'remoteSync'; cv: CvDetail }
  /** With `cv`, only when that snapshot is still the current one; a newer edit stays unsaved. */
  | { __op: 'markSaved'; cv?: CvDetail }
  /** The content on screen is not where it should be saved; the autosave sends it. */
  | { __op: 'markUnsaved' }
  | { __op: 'coalesce'; key: string; now?: number; updater: (prev: CvDetail) => CvDetail };

function isSpecialAction(a: CvHistoryAction): a is Extract<CvHistoryAction, { __op: string }> {
  return typeof a === 'object' && a !== null && '__op' in a;
}

export function createInitialHistoryState(initialCv: CvDetail): CvHistoryState {
  return {
    current: initialCv,
    past: [],
    future: [],
    hydrated: false,
    dirty: false,
    lastCoalesceKey: null,
    lastCoalesceAt: undefined,
  };
}

export function cvHistoryReducer(state: CvHistoryState, action: CvHistoryAction): CvHistoryState {
  if (isSpecialAction(action)) {
    switch (action.__op) {
      case 'hydrate':
        return {
          ...state,
          current: action.cv ?? state.current,
          hydrated: true,
          dirty: action.dirty ?? false,
          lastCoalesceKey: null,
          lastCoalesceAt: undefined,
        };
      case 'remoteSync':
        return {
          ...state,
          current: action.cv,
          past: [...state.past, state.current].slice(-MAX_HISTORY_STEPS),
          future: [],
          hydrated: true,
          dirty: false,
          lastCoalesceKey: null,
          lastCoalesceAt: undefined,
        };
      case 'markSaved':
        if (action.cv && action.cv !== state.current) return state;
        return state.dirty ? { ...state, dirty: false } : state;
      case 'markUnsaved':
        return state.dirty ? state : { ...state, dirty: true };
      case 'undo': {
        if (state.past.length === 0) return state;
        const previous = state.past[state.past.length - 1];
        return {
          ...state,
          current: previous,
          past: state.past.slice(0, -1),
          future: [state.current, ...state.future].slice(0, MAX_HISTORY_STEPS),
          dirty: true,
          lastCoalesceKey: null,
          lastCoalesceAt: undefined,
        };
      }
      case 'redo': {
        if (state.future.length === 0) return state;
        const next = state.future[0];
        return {
          ...state,
          current: next,
          past: [...state.past, state.current].slice(-MAX_HISTORY_STEPS),
          future: state.future.slice(1),
          dirty: true,
          lastCoalesceKey: null,
          lastCoalesceAt: undefined,
        };
      }
      case 'undoStep': {
        const reverted = action.otherwise(state.current);
        // Undone already: `before` can be the last step again, but of an edit made after that.
        if (reverted === state.current) return state;
        return cvHistoryReducer(
          state,
          state.past[state.past.length - 1] === action.before ? { __op: 'undo' } : () => reverted,
        );
      }
      case 'coalesce': {
        const now = action.now ?? Date.now();
        const nextCv = action.updater(state.current);
        if (nextCv === state.current) return state;

        const withinWindow =
          state.lastCoalesceKey === action.key &&
          typeof state.lastCoalesceAt === 'number' &&
          now - state.lastCoalesceAt < COALESCE_WINDOW_MS &&
          state.past.length > 0;

        return {
          ...state,
          current: { ...nextCv, updatedAt: new Date().toISOString() },
          past: withinWindow
            ? state.past
            : [...state.past, state.current].slice(-MAX_HISTORY_STEPS),
          future: [],
          dirty: true,
          lastCoalesceKey: action.key,
          lastCoalesceAt: now,
        };
      }
    }
  }

  const nextCv = typeof action === 'function' ? action(state.current) : action;
  if (nextCv === state.current) return state;

  return {
    ...state,
    current: { ...nextCv, updatedAt: new Date().toISOString() },
    past: [...state.past, state.current].slice(-MAX_HISTORY_STEPS),
    future: [],
    dirty: true,
    lastCoalesceKey: null,
    lastCoalesceAt: undefined,
  };
}
