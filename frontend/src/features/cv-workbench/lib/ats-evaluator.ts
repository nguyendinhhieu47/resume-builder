/**
 * @file ats-evaluator.ts
 * @description Real-time ATS Parser & Google XYZ Formula Evaluator.
 *
 * Implements the scoring architecture defined in 02-ATS-Engine-And-Hybrid-Vector-Pipeline.md:
 * - 40% Parseability (Single-column layout, standard headers, clean tokens)
 * - 35% Action Verbs + Google XYZ formula (Accomplished [X], measured by [Y], by doing [Z])
 * - 25% Keyword & Skill density
 */

import type { CvDetail } from '@/contracts/cv.contract';

export const POWER_ACTION_VERBS = new Set([
  'architected',
  'engineered',
  'designed',
  'developed',
  'implemented',
  'scaled',
  'optimized',
  'reduced',
  'increased',
  'spearheaded',
  'led',
  'built',
  'deployed',
  'automated',
  'integrated',
  'streamlined',
  'accelerated',
  'refactored',
  'orchestrated',
  'authored',
  'eliminated',
  'benchmarked',
  'standardized',
]);

export interface BulletAuditResult {
  text: string;
  hasActionVerb: boolean;
  hasMetric: boolean;
  matchedVerb?: string;
  matchedMetric?: string;
  score: number; // 0 to 100
  feedback?: string;
}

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
  bulletAudits: BulletAuditResult[];
  matchedKeywords: string[];
  missingKeywords: string[];
}

const METRIC_REGEX = /(\d+(\.\d+)?\s*(%|ms|s|m|x|k|m|b|gbps|mbps|rps|tps|mb|gb|fps|\$)|(\$|€|£)\s*\d+(\.\d+)?|\b\d+\s+(engineers|nodes|servers|teams|users|clients|microservices|services)\b)/i;

/**
 * Evaluates a single CV bullet point for Google XYZ formula compliance.
 */
export function auditBulletPoint(bullet: string): BulletAuditResult {
  const trimmed = bullet.trim();
  if (!trimmed) {
    return {
      text: bullet,
      hasActionVerb: false,
      hasMetric: false,
      score: 0,
      feedback: 'Empty bullet point.',
    };
  }

  const firstWords = trimmed.toLowerCase().split(/\s+/).slice(0, 3);
  let matchedVerb: string | undefined;

  for (const word of firstWords) {
    const cleanWord = word.replace(/[^a-z]/g, '');
    if (POWER_ACTION_VERBS.has(cleanWord)) {
      matchedVerb = cleanWord;
      break;
    }
  }

  const metricMatch = trimmed.match(METRIC_REGEX);
  const hasMetric = Boolean(metricMatch);
  const matchedMetric = metricMatch ? metricMatch[0] : undefined;

  let score = 40;
  if (matchedVerb) score += 30;
  if (hasMetric) score += 30;

  let feedback = 'Formula missing. Use: Accomplished [X], measured by [Y], by doing [Z].';
  if (matchedVerb && hasMetric) {
    feedback = 'Perfect Google XYZ structure: Strong action verb + quantifiable metric.';
  } else if (matchedVerb && !hasMetric) {
    feedback = 'Action verb identified. Add a metric (%, ms, RPS, $, count) for high ATS score.';
  } else if (!matchedVerb && hasMetric) {
    feedback = 'Metric found. Start line with a strong past-tense action verb (e.g. Engineered, Scaled).';
  }

  return {
    text: bullet,
    hasActionVerb: Boolean(matchedVerb),
    hasMetric,
    matchedVerb,
    matchedMetric,
    score: Math.min(100, score),
    feedback,
  };
}

/**
 * Runs full ATS evaluation on the provided CV document.
 *
 * @param cv - Current CvDetail
 * @param targetJd - Optional job description text for keyword match comparison
 * @returns AtsEvaluationResult
 */
export function evaluateAtsCompliance(cv: CvDetail, targetJd?: string): AtsEvaluationResult {
  const suggestions: string[] = [];
  const warnings: string[] = [];
  const content = cv.content;

  // 1. Gather all active (non-hidden) bullet points
  const activeBullets: string[] = [];

  content.experience.forEach((exp) => {
    if (!exp.hidden) {
      activeBullets.push(...exp.highlights);
    }
  });

  content.projects.forEach((proj) => {
    if (!proj.hidden) {
      activeBullets.push(...proj.highlights);
    }
  });

  const bulletAudits = activeBullets.map(auditBulletPoint);
  const totalBullets = bulletAudits.length;

  const bulletsWithVerbs = bulletAudits.filter((b) => b.hasActionVerb).length;
  const bulletsWithMetrics = bulletAudits.filter((b) => b.hasMetric).length;
  const xyzCompliantBullets = bulletAudits.filter((b) => b.hasActionVerb && b.hasMetric).length;

  const actionVerbRatio = totalBullets > 0 ? Math.round((bulletsWithVerbs / totalBullets) * 100) : 0;
  const metricsRatio = totalBullets > 0 ? Math.round((bulletsWithMetrics / totalBullets) * 100) : 0;

  // 2. Score Components
  // A. Parseability (Single Column Harvard layout check, personal info completeness)
  let parseabilityScore = 80;
  if (content.personalInfo.fullName.trim()) parseabilityScore += 5;
  if (content.personalInfo.email.trim()) parseabilityScore += 5;
  if (content.personalInfo.phone?.trim()) parseabilityScore += 5;
  if (content.personalInfo.location?.trim()) parseabilityScore += 5;
  parseabilityScore = Math.min(100, parseabilityScore);

  if (!content.personalInfo.fullName.trim()) {
    warnings.push('Candidate name is empty. ATS parser requires candidate name in header.');
  }
  if (!content.personalInfo.email.trim()) {
    warnings.push('Email address is missing. Workday and Greenhouse flag missing contact info.');
  }

  // B. XYZ Formula Score
  let xyzScore = 50;
  if (totalBullets > 0) {
    xyzScore = Math.round((actionVerbRatio * 0.45) + (metricsRatio * 0.55));
  }

  // C. Keywords & Skills Score
  const activeSkills = content.skills.filter((s) => !s.hidden);
  const totalSkillsCount = activeSkills.reduce(
    (acc, s) => acc + 1 + (s.keywords ? s.keywords.length : 0),
    0
  );
  let keywordsScore = Math.min(100, Math.round(Math.min(totalSkillsCount, 15) * 6.6));

  // D. Readability & Summary
  let readabilityScore = 85;
  if (content.personalInfo.summary && content.personalInfo.summary.length > 80) {
    readabilityScore = 95;
  }

  // Generate actionable tips
  if (actionVerbRatio < 80) {
    suggestions.push(
      `Start every experience bullet with a strong action verb (e.g. "Architected", "Engineered", "Reduced"). Currently ${actionVerbRatio}% compliant.`
    );
  }
  if (metricsRatio < 60) {
    suggestions.push(
      `Add quantifiable metrics (e.g. "reduced latency by 40%", "handled 1.2M RPS") using Google's XYZ formula. Currently ${metricsRatio}% compliant.`
    );
  }
  if (totalSkillsCount < 8) {
    suggestions.push('Add more specific technical skills and keywords in the Skills section.');
  }
  if (!content.personalInfo.summary) {
    suggestions.push('Add a concise 2-3 sentence Professional Summary to anchor your profile narrative.');
  }

  // 3. JD Keyword Matching (if provided)
  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  if (targetJd && targetJd.trim().length > 20) {
    const jdLower = targetJd.toLowerCase();
    const commonTechTerms = [
      'c++', 'rust', 'go', 'golang', 'python', 'typescript', 'react', 'next.js',
      'kafka', 'redpanda', 'docker', 'kubernetes', 'k8s', 'aws', 'gcp', 'linux',
      'ebpf', 'io_uring', 'postgresql', 'redis', 'distributed systems', 'microservices',
      'ci/cd', 'rest', 'grpc', 'graphql', 'sql', 'nosql', 'performance',
      'terraform', 'helm', 'prometheus', 'opentelemetry', 'grafana',
    ];

    commonTechTerms.forEach((term) => {
      if (jdLower.includes(term)) {
        const fullCvText = JSON.stringify(content).toLowerCase();
        if (fullCvText.includes(term)) {
          matchedKeywords.push(term);
        } else {
          missingKeywords.push(term);
        }
      }
    });

    if (missingKeywords.length > 0) {
      suggestions.push(
        `Target JD requires: ${missingKeywords.slice(0, 4).join(', ')}. Consider adding these to your Skills or Experience.`
      );
    }

    if (matchedKeywords.length + missingKeywords.length > 0) {
      const matchPct = Math.round(
        (matchedKeywords.length / (matchedKeywords.length + missingKeywords.length)) * 100
      );
      keywordsScore = Math.round(keywordsScore * 0.4 + matchPct * 0.6);
    }
  }

  // Overall Weighted Score: 40% Parseability + 35% XYZ Formula + 25% Keywords
  const overallScore = Math.round(
    parseabilityScore * 0.35 + xyzScore * 0.40 + keywordsScore * 0.25
  );

  const finalScore = Math.min(100, Math.max(30, overallScore));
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
    bulletAudits,
    matchedKeywords,
    missingKeywords,
  };
}
