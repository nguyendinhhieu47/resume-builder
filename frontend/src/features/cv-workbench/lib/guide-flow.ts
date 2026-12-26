/**
 * @file guide-flow.ts
 * @description What the mascot of the builder says and when: the greeting, the tour, a tip.
 */

import type { MascotMemory } from '@/lib/mascot/memory';

import type { BuilderViewMode } from './workbench-url-state';

export type TourStop = 'sections' | 'templates' | 'check' | 'pdf';

export const TOUR: readonly TourStop[] = ['sections', 'templates', 'check', 'pdf'];

export type GuideState =
  | { kind: 'idle' }
  | { kind: 'greeting'; step: 'address' | 'invite' }
  /** `stops` are those that the screen has. */
  | { kind: 'tour'; stops: readonly TourStop[]; stop: TourStop }
  /** For whatever is open, see `tipFor`. */
  | { kind: 'tip' };

export type GuideEvent =
  /** The CV has opened, and `canGreet` said yes. */
  | { type: 'greet'; asksAddress: boolean }
  | { type: 'addressed' }
  | { type: 'startTour' }
  | { type: 'next' }
  | { type: 'stopsSeen'; stops: readonly TourStop[] }
  /** The mascot was pressed. */
  | { type: 'toggle' }
  /** Declined, dismissed, Esc. */
  | { type: 'close' }
  /** Something was typed on the page. */
  | { type: 'typed' }
  /** The mascot has left: the AI mode, the full preview, a conflict, the trash. */
  | { type: 'away' };

const IDLE: GuideState = { kind: 'idle' };

/** The stop itself, or the next one there is; without one the tour is over. */
function tourAt(stops: readonly TourStop[], from: number): GuideState {
  const stop = TOUR.slice(from).find((candidate) => stops.includes(candidate));
  return stop ? { kind: 'tour', stops, stop } : IDLE;
}

export function guideReducer(state: GuideState, event: GuideEvent): GuideState {
  switch (event.type) {
    case 'greet':
      return state.kind === 'idle' ? { kind: 'greeting', step: event.asksAddress ? 'address' : 'invite' } : state;
    case 'addressed':
      return state.kind === 'greeting' ? { kind: 'greeting', step: 'invite' } : state;
    case 'startTour':
      return tourAt(TOUR, 0);
    case 'next':
      return state.kind === 'tour' ? tourAt(state.stops, TOUR.indexOf(state.stop) + 1) : state;
    case 'stopsSeen':
      return state.kind === 'tour' ? tourAt(event.stops, TOUR.indexOf(state.stop)) : state;
    case 'toggle':
      return state.kind === 'idle' ? { kind: 'tip' } : IDLE;
    case 'typed':
      return state.kind === 'tip' ? state : IDLE;
    case 'close':
    case 'away':
      return IDLE;
  }
}

/** Whether the greeting is over for good. Where the mascot only had to leave, it greets next time. */
export function endsGreeting(state: GuideState, event: GuideEvent): boolean {
  return state.kind === 'greeting' && ['startTour', 'close', 'typed', 'toggle'].includes(event.type);
}

export interface GreetInput {
  memory: MascotMemory;
  mode: BuilderViewMode;
  isTrashed: boolean;
  /** Another device has changed the CV, and somebody has to choose. */
  hasConflict: boolean;
}

export function canGreet({ memory, mode, isTrashed, hasConflict }: GreetInput): boolean {
  if (memory.hasMet || memory.isHidden) return false;
  return !isTrashed && !hasConflict && mode !== 'ai' && mode !== 'preview';
}

/** Not when a menu or a dialog has taken the key, nor when it ends the input of a Vietnamese or CJK word. */
export function isEscapeForGuide(event: Pick<KeyboardEvent, 'key' | 'defaultPrevented' | 'isComposing'>): boolean {
  return event.key === 'Escape' && !event.defaultPrevented && !event.isComposing;
}
