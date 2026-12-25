/**
 * @file ats-evaluator.ts
 * @description Multi-industry & multilingual (EN, VI, ZH-CN, ZH-TW, JA, KO) Real-time ATS Parser
 * and Google XYZ Formula Evaluator.
 */

import type { CvContent, CvDetail } from '@/contracts/cv.contract';
import { saysAction } from './action-verbs.ts';
import { extractDomainKeywordsFromJd } from './jd-extract.ts';
import { cvText, MIN_JD_CHARS } from './jd-keywords.ts';
import { containsTerm } from './term-match.ts';

export { extractDomainKeywordsFromJd };

/** What each part counts for in the score; the parts add up to 1. */
export const SCORE_WEIGHTS = { parseability: 0.35, xyzFormula: 0.4, keywordMatch: 0.25 } as const;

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
  /** The word the line opens with; the experience form shows it. */
  matchedVerb?: string;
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
  | { code: 'missingJdKeywords'; keywords: string[] };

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
}

const METRIC_REGEX =
  /(\d+(\.\d+)?\s*(%|％|ms|s|m|x|k|b|bps|gbps|mbps|rps|tps|mb|gb|tb|fps|roi|yoy|qoq|nps|arr|mrr|roas|vnd|₫|\$|€|£|¥|￥|₩|万円|億円|万|萬|亿|億|명|억원|만원|건|배|倍|人|件|名|年|ヶ月|か月|개월|triệu|tỷ|nghìn)|(\$|€|£|¥|￥|₩|₫)\s*\d+(\.\d+)?|\b\d+([.,]\d+)?\+?\s+(engineers|nodes|servers|teams|users|clients|customers|patients|students|campaigns|accounts|leads|deals|projects|publications|citations|branches|stores|markets|stakeholders|members|microservices|services|hours|days|weeks|months|người|khách hàng|dự án|nhân viên|chi nhánh|tháng|năm|tuần|giờ)\b)/i;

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
  const metricMatch = trimmed.match(METRIC_REGEX);
  const hasMetric = Boolean(metricMatch);
  const matchedMetric = metricMatch ? metricMatch[0] : undefined;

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
    matchedVerb: hasActionVerb ? trimmed.split(/\s/, 1)[0].slice(0, 20) : undefined,
    matchedMetric,
    score: Math.min(100, score),
    feedback,
    feedbackCode,
  };
}

/** The entries the CV shows. Old and imported data may not have the list at all. */
const shown = <T extends { hidden?: boolean }>(entries: T[] | null | undefined): T[] =>
  (entries ?? []).filter((entry) => entry && !entry.hidden);

export function evaluateAtsCompliance(cv: CvDetail, targetJd?: string): AtsEvaluationResult {
  const suggestions: string[] = [];
  const warnings: string[] = [];
  const suggestionCodes: AtsSuggestionCode[] = [];
  const warningCodes: AtsWarningCode[] = [];
  const content = cv.content;

  const activeBullets = [...shown(content.experience), ...shown(content.projects), ...shown(content.volunteer)].flatMap(
    (entry) => entry.highlights ?? [],
  );
  const bulletAudits = activeBullets.filter((bullet) => bullet?.trim()).map(auditBulletPoint);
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
  const xyzScore = Math.round(actionVerbRatio * 0.45 + metricsRatio * 0.55);

  const activeSkills = shown(content.skills);
  const activeLangs = shown(content.languages).filter((l) => l.language?.trim());
  const totalSkillsCount =
    activeSkills.reduce((acc, s) => acc + 1 + (s.keywords ? s.keywords.length : 0), 0) +
    activeLangs.length;
  let keywordsScore = Math.min(100, Math.round(Math.min(totalSkillsCount, 15) * 6.6));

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

  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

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
      const matchPct = Math.round(
        (matchedKeywords.length / (matchedKeywords.length + missingKeywords.length)) * 100
      );
      keywordsScore = Math.round(keywordsScore * 0.4 + matchPct * 0.6);
    }
  }

  const finalScore = Math.round(
    parseabilityScore * SCORE_WEIGHTS.parseability +
      xyzScore * SCORE_WEIGHTS.xyzFormula +
      keywordsScore * SCORE_WEIGHTS.keywordMatch
  );

  let status: 'OPTIMAL' | 'GOOD' | 'NEEDS_WORK' = 'NEEDS_WORK';
  if (finalScore >= 85) status = 'OPTIMAL';
  else if (finalScore >= 65) status = 'GOOD';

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
  };
}
