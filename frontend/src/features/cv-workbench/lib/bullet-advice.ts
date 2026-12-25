import { auditBulletPoint } from './ats-evaluator.ts';

export interface BulletAdvice {
  /** `metric`: it has a number, but no verb the audit knows. */
  result: 'strong' | 'metric' | 'needsMetric';
  needsVerb: boolean;
}

/** What to tell about a bullet right below it; `null` while there is nothing to tell. */
export function bulletAdvice(bullet: string): BulletAdvice | null {
  const { feedbackCode, hasActionVerb, hasMetric } = auditBulletPoint(bullet);
  if (feedbackCode === 'empty') return null;
  if (!hasMetric) return { result: 'needsMetric', needsVerb: !hasActionVerb };
  return { result: hasActionVerb ? 'strong' : 'metric', needsVerb: !hasActionVerb };
}
