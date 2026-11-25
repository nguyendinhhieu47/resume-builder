/**
 * @file ats-evaluator.ts
 * @description Multi-industry Real-time ATS Parser & Google XYZ Formula Evaluator.
 *
 * Evaluates resumes across Tech, Business, Finance, Marketing, Design, Operations,
 * Healthcare, Legal, and Academic roles:
 * - 35% Parseability (Layout safety, contact & header completeness)
 * - 40% Action Verbs + Quantifiable Impact (Google XYZ / STAR metrics)
 * - 25% Domain Keyword & JD Semantic Alignment (Dynamic JD keyword extractor)
 */

import type { CvDetail } from '@/contracts/cv.contract';

export const POWER_ACTION_VERBS = new Set([
  // Leadership, Strategy & Management
  'spearheaded', 'led', 'directed', 'orchestrated', 'championed', 'founded', 'established',
  'mentored', 'supervised', 'coached', 'mobilized', 'aligned', 'governed', 'chaired',
  // Business, Sales, Marketing & Finance
  'generated', 'grew', 'increased', 'expanded', 'accelerated', 'launched', 'negotiated',
  'secured', 'closed', 'converted', 'retained', 'forecasted', 'audited', 'advised',
  'monetized', 'positioned', 'campaigned', 'cultivated', 'outperformed', 'exceeded',
  // Operations & Cost Efficiency
  'optimized', 'streamlined', 'reduced', 'eliminated', 'consolidated', 'standardized',
  'restructured', 'transformed', 'revamped', 'automated', 'simplified', 'saved',
  // Design, Product & Creative
  'designed', 'crafted', 'conceptualized', 'prototyped', 'redesigned', 'curated',
  'shaped', 'storyboarded', 'visualized', 'pioneered',
  // Engineering, Data & Systems
  'architected', 'engineered', 'developed', 'implemented', 'scaled', 'built', 'deployed',
  'integrated', 'refactored', 'benchmarked', 'migrated', 'instrumented',
  // Healthcare, Research, Education & Legal
  'authored', 'published', 'researched', 'diagnosed', 'treated', 'rehabilitated',
  'instructed', 'lectured', 'facilitated', 'adjudicated', 'drafted', 'synthesized', 'validated',
]);

export interface BulletAuditResult {
  text: string;
  hasActionVerb: boolean;
  hasMetric: boolean;
  matchedVerb?: string;
  matchedMetric?: string;
  score: number;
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

const METRIC_REGEX =
  /(\d+(\.\d+)?\s*(%|ms|s|m|x|k|b|bps|gbps|mbps|rps|tps|mb|gb|tb|fps|roi|yoy|qoq|nps|arr|mrr|roas|vnd|₫|\$|€|£|¥)|(\$|€|£|¥|₫)\s*\d+(\.\d+)?|\b\d+([.,]\d+)?\+?\s+(engineers|nodes|servers|teams|users|clients|customers|patients|students|campaigns|accounts|leads|deals|projects|publications|citations|branches|stores|markets|stakeholders|members|microservices|services|hours|days|weeks|months)\b)/i;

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

  let feedback = 'Add impact structure: Accomplished [X], measured by [Y], by doing [Z].';
  if (matchedVerb && hasMetric) {
    feedback = 'Strong impact structure: Action verb + quantifiable outcome.';
  } else if (matchedVerb && !hasMetric) {
    feedback = 'Action verb detected. Add a measurable result (%, $, ROI, headcount, or volume).';
  } else if (!matchedVerb && hasMetric) {
    feedback = 'Metric found. Lead with a strong action verb (e.g. Led, Generated, Designed, Engineered).';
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

const JD_STOPWORDS = new Set([
  'about', 'above', 'across', 'after', 'again', 'against', 'along', 'also', 'among', 'around',
  'because', 'before', 'being', 'below', 'between', 'both', 'build', 'building', 'candidate',
  'company', 'closely', 'collaborate', 'communication', 'degree', 'deliver', 'drive', 'driving',
  'duties', 'ensure', 'environment', 'equal', 'every', 'experience', 'fast-paced', 'field',
  'first', 'focus', 'global', 'great', 'group', 'growth', 'hands-on', 'having', 'helping',
  'ideal', 'impact', 'including', 'industry', 'join', 'joining', 'knowledge', 'large', 'least',
  'level', 'looking', 'manage', 'managing', 'minimum', 'modern', 'multiple', 'must', 'needs',
  'office', 'opportunity', 'other', 'partner', 'passion', 'people', 'please', 'plus', 'position',
  'preferred', 'proven', 'qualifications', 'related', 'remote', 'required', 'requirements',
  'responsibilities', 'results', 'role', 'seeking', 'senior', 'skills', 'solve', 'solving',
  'strong', 'success', 'support', 'teams', 'their', 'there', 'these', 'those', 'through',
  'timely', 'together', 'tools', 'track', 'understanding', 'using', 'various', 'within',
  'working', 'world', 'years', 'anh', 'các', 'cho', 'chúng', 'công', 'của', 'cùng', 'được',
  'hoặc', 'khả', 'kinh', 'làm', 'liên', 'mới', 'một', 'năm', 'năng', 'nghiệm', 'người',
  'nhóm', 'những', 'phát', 'phối', 'quản', 'tham', 'theo', 'thực', 'tiếp', 'trên', 'triển',
  'trong', 'tuyển', 'ứng', 'việc', 'viên', 'với', 'yêu', 'cầu',
]);

const CURATED_MULTI_INDUSTRY_TERMS = [
  // Business, Finance, Marketing, Sales & Operations
  'p&l', 'financial modeling', 'ifrs', 'gaap', 'cfa', 'acca', 'cpa', 'audit', 'fp&a',
  'valuation', 'mergers', 'risk management', 'bloomberg', 'sap', 'erp', 'crm', 'salesforce',
  'hubspot', 'google ads', 'meta ads', 'seo', 'sem', 'roas', 'cac', 'ltv', 'b2b', 'b2c',
  'go-to-market', 'gtm', 'product marketing', 'brand strategy', 'content strategy',
  'supply chain', 'procurement', 'six sigma', 'lean', 'agile', 'scrum', 'okr', 'kpi',
  'power bi', 'tableau', 'excel', 'stakeholder management', 'project management', 'pmp',
  // Design, Product & Media
  'figma', 'design systems', 'wireframing', 'prototyping', 'usability testing', 'user research',
  'ui/ux', 'interaction design', 'information architecture', 'wcag', 'accessibility',
  'adobe creative suite', 'photoshop', 'illustrator', 'after effects', 'autocad', 'revit',
  'product roadmap', 'a/b testing', 'product strategy',
  // Healthcare, Academic, Education & Legal
  'clinical trials', 'patient care', 'biostatistics', 'epidemiology', 'spss', 'hipaa', 'gcp',
  'electronic health records', 'ehr', 'diagnostics', 'curriculum design', 'pedagogy',
  'contract law', 'due diligence', 'regulatory compliance', 'intellectual property', 'litigation',
  // Software, Data & Cloud
  'python', 'sql', 'r', 'go', 'golang', 'rust', 'c++', 'java', 'typescript', 'javascript',
  'react', 'next.js', 'node.js', 'postgresql', 'mysql', 'mongodb', 'redis', 'kafka',
  'docker', 'kubernetes', 'aws', 'gcp', 'azure', 'ci/cd', 'terraform', 'microservices',
  'graphql', 'rest api', 'machine learning', 'deep learning', 'pytorch', 'spark', 'dbt',
];

/**
 * Dynamically extracts multi-industry keywords & skill tokens from ANY Job Description.
 */
export function extractDomainKeywordsFromJd(jd: string, limit = 18): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const jdLower = jd.toLowerCase();

  const addCandidate = (term: string) => {
    const clean = term.trim().toLowerCase();
    if (clean.length < 2 || JD_STOPWORDS.has(clean) || seen.has(clean)) return;
    seen.add(clean);
    found.push(clean);
  };

  // 1. Exact curated multi-industry phrases & acronyms present in JD
  for (const term of CURATED_MULTI_INDUSTRY_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i');
    if (re.test(jdLower)) {
      addCandidate(term);
      if (found.length >= limit) return found;
    }
  }

  // 2. Capitalized domain terms / acronyms (e.g., IELTS, JLPT, GDPR, MedTech, FinOps, HubSpot)
  const capMatches = jd.match(/\b([A-Z][A-Za-z0-9+&/.-]{2,18}|[A-Z]{2,8})\b/g) || [];
  for (const raw of capMatches) {
    const clean = raw.replace(/[.,;:()]+$/g, '');
    if (clean.length >= 3 && !JD_STOPWORDS.has(clean.toLowerCase())) {
      addCandidate(clean);
      if (found.length >= limit) return found;
    }
  }

  // 3. Frequent domain nouns/skills (5+ chars) when JD uses plain lowercase text
  const freq = new Map<string, number>();
  const tokens = jdLower.match(/[a-z0-9+#.-]{5,20}/g) || [];
  for (const tok of tokens) {
    if (JD_STOPWORDS.has(tok) || /^\d+$/.test(tok)) continue;
    freq.set(tok, (freq.get(tok) ?? 0) + 1);
  }
  const ranked = [...freq.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1]);
  for (const [tok] of ranked) {
    addCandidate(tok);
    if (found.length >= limit) break;
  }

  return found;
}

export function evaluateAtsCompliance(cv: CvDetail, targetJd?: string): AtsEvaluationResult {
  const suggestions: string[] = [];
  const warnings: string[] = [];
  const content = cv.content;

  const activeBullets: string[] = [];
  content.experience.forEach((exp) => {
    if (!exp.hidden) activeBullets.push(...exp.highlights);
  });
  content.projects.forEach((proj) => {
    if (!proj.hidden) activeBullets.push(...proj.highlights);
  });
  (content.volunteer || []).forEach((vol) => {
    if (!vol.hidden) activeBullets.push(...(vol.highlights || []));
  });

  const bulletAudits = activeBullets.filter((b) => b.trim().length > 0).map(auditBulletPoint);
  const totalBullets = bulletAudits.length;

  const bulletsWithVerbs = bulletAudits.filter((b) => b.hasActionVerb).length;
  const bulletsWithMetrics = bulletAudits.filter((b) => b.hasMetric).length;
  const xyzCompliantBullets = bulletAudits.filter((b) => b.hasActionVerb && b.hasMetric).length;

  const actionVerbRatio = totalBullets > 0 ? Math.round((bulletsWithVerbs / totalBullets) * 100) : 0;
  const metricsRatio = totalBullets > 0 ? Math.round((bulletsWithMetrics / totalBullets) * 100) : 0;

  let parseabilityScore = 80;
  if (content.personalInfo.fullName.trim()) parseabilityScore += 5;
  if (content.personalInfo.email.trim()) parseabilityScore += 5;
  if (content.personalInfo.phone?.trim()) parseabilityScore += 5;
  if (content.personalInfo.location?.trim()) parseabilityScore += 5;
  parseabilityScore = Math.min(100, parseabilityScore);

  if (!content.personalInfo.fullName.trim()) {
    warnings.push('Candidate name is empty. ATS parsers require your full name in the header.');
  }
  if (!content.personalInfo.email.trim()) {
    warnings.push('Email address is missing. Applicant tracking systems flag missing contact info.');
  }

  let xyzScore = 50;
  if (totalBullets > 0) {
    xyzScore = Math.round(actionVerbRatio * 0.45 + metricsRatio * 0.55);
  }

  const activeSkills = content.skills.filter((s) => !s.hidden);
  const activeLangs = (content.languages || []).filter((l) => !l.hidden && l.language.trim());
  const totalSkillsCount =
    activeSkills.reduce((acc, s) => acc + 1 + (s.keywords ? s.keywords.length : 0), 0) +
    activeLangs.length;
  let keywordsScore = Math.min(100, Math.round(Math.min(totalSkillsCount, 15) * 6.6));

  let readabilityScore = 85;
  if (content.personalInfo.summary && content.personalInfo.summary.length > 80) {
    readabilityScore = 95;
  }

  if (actionVerbRatio < 80) {
    suggestions.push(
      `Start every bullet with a strong action verb (e.g. "Led", "Generated", "Designed", "Streamlined", "Engineered"). Currently ${actionVerbRatio}% compliant.`
    );
  }
  if (metricsRatio < 60) {
    suggestions.push(
      `Quantify outcomes with concrete numbers (%, revenue, ROI, clients, patients, or time saved). Currently ${metricsRatio}% compliant.`
    );
  }
  if (totalSkillsCount < 8) {
    suggestions.push('Add more domain-specific competencies, tools, or languages to strengthen ATS keyword coverage.');
  }
  if (!content.personalInfo.summary) {
    suggestions.push('Add a concise 2–3 sentence Summary to anchor your domain expertise and career level.');
  }

  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  if (targetJd && targetJd.trim().length > 20) {
    const extractedTerms = extractDomainKeywordsFromJd(targetJd, 18);
    const fullCvText = JSON.stringify(content).toLowerCase();

    extractedTerms.forEach((term) => {
      if (fullCvText.includes(term.toLowerCase())) {
        matchedKeywords.push(term);
      } else {
        missingKeywords.push(term);
      }
    });

    if (missingKeywords.length > 0) {
      suggestions.push(
        `Target JD highlights: ${missingKeywords.slice(0, 5).join(', ')}. Consider weaving relevant ones into Skills or Experience.`
      );
    }

    if (matchedKeywords.length + missingKeywords.length > 0) {
      const matchPct = Math.round(
        (matchedKeywords.length / (matchedKeywords.length + missingKeywords.length)) * 100
      );
      keywordsScore = Math.round(keywordsScore * 0.4 + matchPct * 0.6);
    }
  }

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
