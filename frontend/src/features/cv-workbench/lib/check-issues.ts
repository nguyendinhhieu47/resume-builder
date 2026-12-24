/**
 * @file check-issues.ts
 * @description What the Check panel lists as worth fixing, from the evaluator's result.
 */

import type { AtsEvaluationResult } from './ats-evaluator.ts';

export type CheckIssue =
  | { code: 'missingName' | 'missingEmail' | 'noBullets' | 'lowSkills' | 'missingSummary' }
  /** `bullets`: the ones without; `ratio`: how many percent have it. */
  | { code: 'lowActionVerbs' | 'lowMetrics'; ratio: number; bullets: string[] }
  | { code: 'missingJdKeywords'; keywords: string[] };

export function checkIssues(result: AtsEvaluationResult): CheckIssue[] {
  const issues: CheckIssue[] = result.warningCodes.map((code) => ({ code }));
  // Without bullets both ratios are 0, which would be two notes about nothing.
  if (result.totalBullets === 0) issues.push({ code: 'noBullets' });

  for (const suggestion of result.suggestionCodes) {
    switch (suggestion.code) {
      case 'lowActionVerbs':
      case 'lowMetrics': {
        if (result.totalBullets === 0) break;
        const has = suggestion.code === 'lowMetrics' ? 'hasMetric' : 'hasActionVerb';
        const bullets = result.bulletAudits.filter((audit) => !audit[has]).map((audit) => audit.text);
        issues.push({ code: suggestion.code, ratio: suggestion.ratio, bullets });
        break;
      }
      case 'missingJdKeywords':
        // The suggestion itself names only the first few.
        issues.push({ code: suggestion.code, keywords: result.missingKeywords });
        break;
      default:
        issues.push({ code: suggestion.code });
    }
  }
  return issues;
}

/** The start of a text, on one line, cut between words where there are any. */
export function excerpt(text: string, max = 110): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
