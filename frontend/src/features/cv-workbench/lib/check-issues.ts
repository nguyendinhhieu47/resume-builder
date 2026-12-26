/**
 * @file check-issues.ts
 * @description What the Check panel lists as worth fixing, from the evaluator's result.
 */

import { atsScoreStatus } from '../../../lib/status-role.ts';
import type { AtsEvaluationResult, AtsWarningCode } from './ats-evaluator.ts';

export type CheckIssue =
  | { code: AtsWarningCode | 'noBullets' | 'lowSkills' | 'missingSummary' }
  /**
   * `bullets`: the ones without; `ratio`: how many percent have it. `points`: that is enough for a
   * CV, but the score goes up by so much when all of them have it.
   */
  | { code: 'lowActionVerbs' | 'lowMetrics'; ratio: number; bullets: string[]; points?: number }
  | { code: 'moreSkills'; count: number; points: number }
  | { code: 'missingJdKeywords'; keywords: string[] }
  /** `section`: the part of the CV the first one is in; `path`: the very field, for the AI. */
  | { code: 'wordingIssues'; section: string; items: { phrase: string; path: string }[] };

/** Worth doing, but the score does not count it. `wordingIssues` is kept apart below. */
const NO_POINTS = new Set<CheckIssue['code']>(['missingSummary']);

/** What still raises the score of a CV that has nothing wrong with it. */
function raisesScore({ pointsLeft, ...result }: AtsEvaluationResult): CheckIssue[] {
  const without = (has: 'hasActionVerb' | 'hasMetric') =>
    result.bulletAudits.filter((audit) => !audit[has]).map((audit) => audit.text);
  const all: (CheckIssue & { points: number })[] = [
    { code: 'lowActionVerbs', ratio: result.actionVerbRatio, bullets: without('hasActionVerb'), points: pointsLeft.actionVerbs },
    { code: 'lowMetrics', ratio: result.metricsRatio, bullets: without('hasMetric'), points: pointsLeft.metrics },
    { code: 'moreSkills', count: result.skillsLeft, points: pointsLeft.skills },
  ];
  return all.filter(({ points }) => points > 0);
}

/**
 * Below the score that counts as ready there is always something here: the documents page asks to
 * go on, by the same `atsScoreStatus`, and leads to this list.
 */
export function checkIssues(result: AtsEvaluationResult): CheckIssue[] {
  const issues: CheckIssue[] = result.warningCodes.map((code) => ({ code }));
  // Without bullets both ratios are 0, which would be two notes about nothing.
  if (result.totalBullets === 0) issues.push({ code: 'noBullets' });

  const wording: CheckIssue[] = [];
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
      case 'wordingIssues':
        wording.push({ code: suggestion.code, section: suggestion.section, items: suggestion.items });
        break;
      default:
        issues.push({ code: suggestion.code });
    }
  }
  const costsPoints = issues.some(({ code }) => !NO_POINTS.has(code));
  if (!costsPoints && atsScoreStatus(result.score) !== 'success') issues.push(...raisesScore(result));
  // Last: what moves the score comes first.
  return [...issues, ...wording];
}

/** The start of a text, on one line, cut between words where there are any. */
export function excerpt(text: string, max = 110): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
