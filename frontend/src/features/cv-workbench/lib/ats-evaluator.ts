/**
 * @file ats-evaluator.ts
 * @description Multi-industry & multilingual (EN, VI, ZH-CN, ZH-TW, JA, KO) Real-time ATS Parser
 * and Google XYZ Formula Evaluator.
 */

import type { CvContent, CvDetail } from '@/contracts/cv.contract';
import { saidOf, shownEntries } from '../../../lib/cv-entries.ts';
import { atsScoreStatus } from '../../../lib/status-role.ts';
import { lintCvContent } from '../../../lib/writing-rules/lint.ts';
import type { WritingFinding } from '../../../lib/writing-rules/types.ts';
import { saysAction } from './action-verbs.ts';
import { findFigure } from './figures.ts';
import { extractDomainKeywordsFromJd } from './jd-extract.ts';
import { cvText, MIN_JD_CHARS } from './jd-keywords.ts';
import { containsTerm } from './term-match.ts';

export { extractDomainKeywordsFromJd };

/** What each part counts for in the score; the parts add up to 1. */
export const SCORE_WEIGHTS = { parseability: 0.35, xyzFormula: 0.4, keywordMatch: 0.25 } as const;

/** Skills, their keywords and languages: with this many the CV has all the points for them. */
const ENOUGH_SKILLS = 15;
const skillScore = (count: number) => Math.min(100, Math.round(Math.min(count, ENOUGH_SKILLS) * 6.6));

/** Percent of the bullets with an action verb, and with a figure. */
const bulletScore = (verbs: number, figures: number) => Math.round(verbs * 0.45 + figures * 0.55);

export type BulletFeedbackCode =
  | 'empty'
  | 'strong'
  | 'missingMetric'
  | 'missingVerb'
  | 'addStructure';

export interface BulletAuditResult {
  text: string;
  hasActionVerb: boolean;
  hasMetric: boolean;
  matchedMetric?: string;
  score: number;
  feedback?: string;
  feedbackCode?: BulletFeedbackCode;
}

export type AtsWarningCode = 'missingName' | 'missingEmail' | 'missingPhone' | 'missingLocation';

export type AtsSuggestionCode =
  | { code: 'lowActionVerbs'; ratio: number }
  | { code: 'lowMetrics'; ratio: number }
  | { code: 'lowSkills' }
  | { code: 'missingSummary' }
  | { code: 'missingJdKeywords'; keywords: string[] }
  | {
      code: 'wordingIssues';
      count: number;
      /** Top-level CV section of the first one, e.g. `personalInfo` or `experience`. */
      section: string;
      items: { phrase: string; path: string }[];
    };

export interface AtsEvaluationResult {
  score: number;
  overallScore: number;
  status: 'OPTIMAL' | 'GOOD' | 'NEEDS_WORK';
  breakdown: {
    parseability: number;
    xyzFormula: number;
    keywordMatch: number;
    readability: number;
  };
  categoryScores: {
    parseability: number;
    xyzFormula: number;
    keywords: number;
    readability: number;
  };
  totalBullets: number;
  xyzCompliantBullets: number;
  actionVerbRatio: number;
  metricsRatio: number;
  suggestions: string[];
  warnings: string[];
  suggestionCodes: AtsSuggestionCode[];
  warningCodes: AtsWarningCode[];
  bulletAudits: BulletAuditResult[];
  matchedKeywords: string[];
  missingKeywords: string[];
  /** Hints of the shared writing rules. They never change a score. */
  writingFindings: WritingFinding[];
  /** How many skills or languages more bring all the points for them. */
  skillsLeft: number;
  /** The points the score goes up when every bullet has it, or the skills are enough. */
  pointsLeft: { actionVerbs: number; metrics: number; skills: number };
}

export function auditBulletPoint(bullet: string): BulletAuditResult {
  const trimmed = bullet.trim();
  if (!trimmed) {
    return {
      text: bullet,
      hasActionVerb: false,
      hasMetric: false,
      score: 0,
      feedback: 'Empty bullet point.',
      feedbackCode: 'empty',
    };
  }

  const hasActionVerb = saysAction(trimmed);
  const matchedMetric = findFigure(trimmed);
  const hasMetric = matchedMetric !== undefined;

  let score = 40;
  if (hasActionVerb) score += 30;
  if (hasMetric) score += 30;

  let feedback = 'Add impact structure: Accomplished [X], measured by [Y], by doing [Z].';
  let feedbackCode: BulletFeedbackCode = 'addStructure';
  if (hasActionVerb && hasMetric) {
    feedback = 'Strong impact structure: Action verb + quantifiable outcome.';
    feedbackCode = 'strong';
  } else if (hasActionVerb && !hasMetric) {
    feedback = 'Action verb detected. Add a measurable result (%, $, ROI, headcount, or volume).';
    feedbackCode = 'missingMetric';
  } else if (!hasActionVerb && hasMetric) {
    feedback = 'Metric found. Lead with a strong action verb (e.g. Led, Generated, Designed, Engineered).';
    feedbackCode = 'missingVerb';
  }

  return {
    text: bullet,
    hasActionVerb,
    hasMetric,
    matchedMetric,
    score: Math.min(100, score),
    feedback,
    feedbackCode,
  };
}

export function evaluateAtsCompliance(cv: CvDetail, targetJd?: string): AtsEvaluationResult {
  const suggestions: string[] = [];
  const warnings: string[] = [];
  const suggestionCodes: AtsSuggestionCode[] = [];
  const warningCodes: AtsWarningCode[] = [];
  const content = cv.content;

  const { experience, projects, volunteer, skills, languages } = shownEntries(content);
  const bulletAudits = [...experience, ...projects, ...volunteer]
    .flatMap((entry) => saidOf(entry.highlights))
    .map(auditBulletPoint);
  const totalBullets = bulletAudits.length;

  const bulletsWithVerbs = bulletAudits.filter((b) => b.hasActionVerb).length;
  const bulletsWithMetrics = bulletAudits.filter((b) => b.hasMetric).length;
  const xyzCompliantBullets = bulletAudits.filter((b) => b.hasActionVerb && b.hasMetric).length;

  const actionVerbRatio = totalBullets > 0 ? Math.round((bulletsWithVerbs / totalBullets) * 100) : 0;
  const metricsRatio = totalBullets > 0 ? Math.round((bulletsWithMetrics / totalBullets) * 100) : 0;

  const { fullName, email, phone, location, summary }: Partial<CvContent['personalInfo']> = content.personalInfo ?? {};
  const contactFields = [fullName, email, phone, location];
  const parseabilityScore = (contactFields.filter((field) => field?.trim()).length / contactFields.length) * 100;

  if (!fullName?.trim()) {
    warnings.push('Candidate name is empty. ATS parsers require your full name in the header.');
    warningCodes.push('missingName');
  }
  if (!email?.trim()) {
    warnings.push('Email address is missing. Applicant tracking systems flag missing contact info.');
    warningCodes.push('missingEmail');
  }
  if (!phone?.trim()) {
    warnings.push('Phone number is missing.');
    warningCodes.push('missingPhone');
  }
  if (!location?.trim()) {
    warnings.push('Location is missing.');
    warningCodes.push('missingLocation');
  }

  // Both are 0 without any bullet.
  const xyzScore = bulletScore(actionVerbRatio, metricsRatio);

  const totalSkillsCount =
    skills.reduce((count, { name, keywords }) => count + saidOf([name, ...(keywords ?? [])]).length, 0) + languages.length;

  let readabilityScore = 85;
  if (summary && summary.length > 80) {
    readabilityScore = 95;
  }

  if (actionVerbRatio < 80) {
    suggestions.push(
      `Start every bullet with a strong action verb (e.g. "Led", "Generated", "Designed", "Streamlined", "Engineered"). Currently ${actionVerbRatio}% compliant.`
    );
    suggestionCodes.push({ code: 'lowActionVerbs', ratio: actionVerbRatio });
  }
  if (metricsRatio < 60) {
    suggestions.push(
      `Quantify outcomes with concrete numbers (%, revenue, ROI, clients, patients, or time saved). Currently ${metricsRatio}% compliant.`
    );
    suggestionCodes.push({ code: 'lowMetrics', ratio: metricsRatio });
  }
  if (totalSkillsCount < 8) {
    suggestions.push('Add more domain-specific competencies, tools, or languages to strengthen ATS keyword coverage.');
    suggestionCodes.push({ code: 'lowSkills' });
  }
  if (!summary) {
    suggestions.push('Add a concise 2–3 sentence Summary to anchor your domain expertise and career level.');
    suggestionCodes.push({ code: 'missingSummary' });
  }

  const writingFindings = lintCvContent(content, { shownOnly: true });
  const items = writingFindings
    .filter(({ severity }) => severity === 'warning')
    .map(({ phrase, path = '' }) => ({ phrase, path }));
  if (items.length > 0) {
    suggestionCodes.push({ code: 'wordingIssues', count: items.length, section: items[0].path.split(/[.[]/)[0], items });
  }

  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  let matchPct: number | null = null;
  if (targetJd && targetJd.trim().length > MIN_JD_CHARS) {
    const extractedTerms = extractDomainKeywordsFromJd(targetJd);
    const fullCvText = cvText(content);

    extractedTerms.forEach((term) => {
      if (containsTerm(fullCvText, term)) {
        matchedKeywords.push(term);
      } else {
        missingKeywords.push(term);
      }
    });

    if (missingKeywords.length > 0) {
      const topMissing = missingKeywords.slice(0, 5);
      suggestions.push(
        `Target JD highlights: ${topMissing.join(', ')}. Consider weaving relevant ones into Skills or Experience.`
      );
      suggestionCodes.push({ code: 'missingJdKeywords', keywords: topMissing });
    }

    if (matchedKeywords.length + missingKeywords.length > 0) {
      matchPct = Math.round(
        (matchedKeywords.length / (matchedKeywords.length + missingKeywords.length)) * 100
      );
    }
  }

  const keywordScore = (skillCount: number) =>
    matchPct === null
      ? skillScore(skillCount)
      : Math.round(skillScore(skillCount) * 0.4 + matchPct * 0.6);
  const keywordsScore = keywordScore(totalSkillsCount);

  const total = (bullets: number, keywords: number) =>
    Math.round(
      parseabilityScore * SCORE_WEIGHTS.parseability +
        bullets * SCORE_WEIGHTS.xyzFormula +
        keywords * SCORE_WEIGHTS.keywordMatch
    );
  const finalScore = total(xyzScore, keywordsScore);
  const pointsLeft = {
    actionVerbs: totalBullets > 0 ? total(bulletScore(100, metricsRatio), keywordsScore) - finalScore : 0,
    metrics: totalBullets > 0 ? total(bulletScore(actionVerbRatio, 100), keywordsScore) - finalScore : 0,
    skills: total(xyzScore, keywordScore(Math.max(totalSkillsCount, ENOUGH_SKILLS))) - finalScore,
  };

  const level = atsScoreStatus(finalScore);
  const status = level === 'success' ? 'OPTIMAL' : level === 'warning' ? 'GOOD' : 'NEEDS_WORK';

  return {
    score: finalScore,
    overallScore: finalScore,
    status,
    breakdown: {
      parseability: parseabilityScore,
      xyzFormula: xyzScore,
      keywordMatch: keywordsScore,
      readability: readabilityScore,
    },
    categoryScores: {
      parseability: parseabilityScore,
      xyzFormula: xyzScore,
      keywords: keywordsScore,
      readability: readabilityScore,
    },
    totalBullets,
    xyzCompliantBullets,
    actionVerbRatio,
    metricsRatio,
    suggestions,
    warnings,
    suggestionCodes,
    warningCodes,
    bulletAudits,
    matchedKeywords,
    missingKeywords,
    writingFindings,
    skillsLeft: Math.max(0, ENOUGH_SKILLS - totalSkillsCount),
    pointsLeft,
  };
}
