import { CircleCheck, Lightbulb, TriangleAlert, type LucideIcon } from 'lucide-react';

import { atsScoreStatus } from '@/lib/status-role';

export type LevelStatus = 'success' | 'warning' | 'attention';

/** The icon that goes with a level's colour and words. */
export const LEVEL_ICON: Record<LevelStatus, LucideIcon> = {
  success: CircleCheck,
  warning: Lightbulb,
  attention: TriangleAlert,
};

export const LEVEL_LABEL = {
  success: 'levelSuccess',
  warning: 'levelWarning',
  attention: 'levelAttention',
} as const satisfies Record<LevelStatus, string>;

/** The level of a score that exists; `atsScoreStatus` has one more, for "not scored". */
export function scoreLevel(score: number): LevelStatus {
  const status = atsScoreStatus(score);
  return status === 'success' || status === 'warning' ? status : 'attention';
}
