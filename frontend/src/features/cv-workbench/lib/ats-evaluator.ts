/**
 * @file ats-evaluator.ts
 * @description Multi-industry & multilingual (EN, VI, ZH-CN, ZH-TW, JA, KO) Real-time ATS Parser
 * and Google XYZ Formula Evaluator.
 */

import type { CvDetail } from '@/contracts/cv.contract';
import {
  CAPITALISED_WORD,
  containsTerm,
  cvText,
  LOWERCASE_WORD,
  MAX_JD_KEYWORDS,
  MIN_JD_CHARS,
} from './jd-keywords.ts';

/** What each part counts for in the score; the parts add up to 1. */
export const SCORE_WEIGHTS = { parseability: 0.35, xyzFormula: 0.4, keywordMatch: 0.25 } as const;

export const POWER_ACTION_VERBS = new Set([
  // English — Leadership, Strategy & Management
  'spearheaded', 'led', 'directed', 'orchestrated', 'championed', 'founded', 'established',
  'mentored', 'supervised', 'coached', 'mobilized', 'aligned', 'governed', 'chaired',
  // English — Business, Sales, Marketing & Finance
  'generated', 'grew', 'increased', 'expanded', 'accelerated', 'launched', 'negotiated',
  'secured', 'closed', 'converted', 'retained', 'forecasted', 'audited', 'advised',
  'monetized', 'positioned', 'campaigned', 'cultivated', 'outperformed', 'exceeded',
  // English — Operations & Cost Efficiency
  'optimized', 'streamlined', 'reduced', 'eliminated', 'consolidated', 'standardized',
  'restructured', 'transformed', 'revamped', 'automated', 'simplified', 'saved',
  // English — Design, Product & Creative
  'designed', 'crafted', 'conceptualized', 'prototyped', 'redesigned', 'curated',
  'shaped', 'storyboarded', 'visualized', 'pioneered',
  // English — Engineering, Data & Systems
  'architected', 'engineered', 'developed', 'implemented', 'scaled', 'built', 'deployed',
  'integrated', 'refactored', 'benchmarked', 'migrated', 'instrumented',
  // English — Healthcare, Research, Education & Legal
  'authored', 'published', 'researched', 'diagnosed', 'treated', 'rehabilitated',
  'instructed', 'lectured', 'facilitated', 'adjudicated', 'drafted', 'synthesized', 'validated',
]);

const MULTILINGUAL_ACTION_PREFIXES = [
  // Vietnamese (matched lowercase at start of bullet)
  'xây dựng', 'thiết kế', 'phát triển', 'triển khai', 'tối ưu', 'lãnh đạo', 'dẫn dắt',
  'quản lý', 'điều phối', 'cải thiện', 'tăng trưởng', 'giảm thiểu', 'tiết kiệm',
  'tự động hóa', 'chuyển đổi', 'tạo ra', 'đạt được', 'vận hành', 'nghiên cứu',
  'phân tích', 'đào tạo', 'hướng dẫn', 'thương lượng', 'mở rộng', 'khởi xướng',
  // Chinese (Simplified & Traditional)
  '主导', '主導', '负责', '負責', '设计', '設計', '开发', '開發', '构建', '構建',
  '搭建', '优化', '優化', '提升', '推动', '推動', '实施', '實施', '上线', '上線',
  '策划', '策劃', '统筹', '統籌', '协调', '協調', '管理', '领导', '領導',
  '重构', '重構', '降低', '节省', '節省', '实现', '實現', '完成', '建立', '拓展',
  // Japanese
  '主導', '担当', '設計', '開発', '構築', '推進', '改善', '最適化', '運用', '管理',
  '統括', '立ち上げ', '自動化', '削減', '向上', '達成', '実現', '導入', '刷新',
  'リード', 'マネジメント', '企画', '提案', '折衝', '育成',
  // Korean
  '주도', '설계', '개발', '구축', '개선', '최적화', '운영', '관리', '총괄',
  '리드', '기획', '달성', '절감', '향상', '자동화', '도입', '확장', '협업',
  '이끌', '구현', '배포', '분석', '런칭',
];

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
  matchedVerb?: string;
  matchedMetric?: string;
  score: number;
  feedback?: string;
  feedbackCode?: BulletFeedbackCode;
}

export type AtsWarningCode = 'missingName' | 'missingEmail';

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

function detectActionVerb(trimmed: string): string | undefined {
  const lower = trimmed.toLowerCase();

  // Check multilingual prefixes (Vietnamese, Chinese, Japanese, Korean)
  for (const prefix of MULTILINGUAL_ACTION_PREFIXES) {
    if (lower.startsWith(prefix) || lower.includes(prefix)) {
      return prefix;
    }
  }

  // English leading words
  const firstWords = lower.split(/\s+/).slice(0, 3);
  for (const word of firstWords) {
    const cleanWord = word.replace(/[^a-z]/g, '');
    if (POWER_ACTION_VERBS.has(cleanWord)) {
      return cleanWord;
    }
  }
  return undefined;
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

  const matchedVerb = detectActionVerb(trimmed);
  const metricMatch = trimmed.match(METRIC_REGEX);
  const hasMetric = Boolean(metricMatch);
  const matchedMetric = metricMatch ? metricMatch[0] : undefined;

  let score = 40;
  if (matchedVerb) score += 30;
  if (hasMetric) score += 30;

  let feedback = 'Add impact structure: Accomplished [X], measured by [Y], by doing [Z].';
  let feedbackCode: BulletFeedbackCode = 'addStructure';
  if (matchedVerb && hasMetric) {
    feedback = 'Strong impact structure: Action verb + quantifiable outcome.';
    feedbackCode = 'strong';
  } else if (matchedVerb && !hasMetric) {
    feedback = 'Action verb detected. Add a measurable result (%, $, ROI, headcount, or volume).';
    feedbackCode = 'missingMetric';
  } else if (!matchedVerb && hasMetric) {
    feedback = 'Metric found. Lead with a strong action verb (e.g. Led, Generated, Designed, Engineered).';
    feedbackCode = 'missingVerb';
  }

  return {
    text: bullet,
    hasActionVerb: Boolean(matchedVerb),
    hasMetric,
    matchedVerb,
    matchedMetric,
    score: Math.min(100, score),
    feedback,
    feedbackCode,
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
  // Common CJK generic JD words
  '经验', '経験', '경험', '以上', '能力', '負責', '负责', '業務', '业务', '必須', '必須',
  '歓迎', '우대', '필수', '관련', '업무', '담당', '자격', '요건', '募集', '求人',
  // Words that open a sentence and so are capitalised
  'the', 'our', 'you', 'your', 'and', 'for', 'with', 'are', 'will', 'this', 'that', 'from', 'have',
  'has', 'who', 'what', 'why', 'how', 'all', 'any', 'can', 'may', 'not', 'but', 'its', 'they', 'when',
  'where', 'well', 'work', 'job', 'new', 'team', 'offer', 'benefits', 'salary', 'apply', 'nice',
  'good', 'bonus', 'full-time', 'part-time', 'description', 'summary', 'overview',
  // Vietnamese syllables without accents, which look like capitalised English words
  'quy', 'thi', 'chi', 'cao', 'giao', 'trao', 'tham', 'ban', 'sinh', 'khi', 'hay', 'nam', 'thu',
  'nhanh', 'trung', 'tinh', 'thanh', 'linh', 'kinh', 'gia', 'lao', 'mang', 'xin',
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
  // East Asian Certifications & Domain Keywords
  'jlpt', 'n1', 'n2', 'topik', 'opic', 'hsk', 'toeic', 'ielts',
  'マイクロサービス', 'クラウド', 'アジャイル', 'データ分析',
  '마이크로서비스', '클라우드', '애자일', '데이터 분석',
  '微服务', '微服務', '云计算', '雲端運算', '数据分析', '數據分析', '供应链', '供應鏈',
];

/**
 * Dynamically extracts multi-industry keywords & skill tokens from ANY Job Description (Latin, VI, ZH, JA, KO).
 */
export function extractDomainKeywordsFromJd(text: string, limit = MAX_JD_KEYWORDS): string[] {
  // Accents as one character, or a letter would look like the end of its word.
  const jd = text.normalize('NFC');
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
    const isCjkTerm = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(term);
    if (isCjkTerm) {
      if (jdLower.includes(term.toLowerCase())) {
        addCandidate(term);
        if (found.length >= limit) return found;
      }
      continue;
    }
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i');
    if (re.test(jdLower)) {
      addCandidate(term);
      if (found.length >= limit) return found;
    }
  }

  // 2. Capitalized domain terms / acronyms (e.g., IELTS, JLPT, GDPR, MedTech, FinOps, HubSpot)
  const capMatches = jd.match(CAPITALISED_WORD) || [];
  for (const raw of capMatches) {
    const clean = raw.replace(/[.,;:()/&-]+$/g, '');
    if (clean.length >= 3 && !JD_STOPWORDS.has(clean.toLowerCase())) {
      addCandidate(clean);
      if (found.length >= limit) return found;
    }
  }

  // 3. CJK domain compounds (2-8 chars separated by punctuation/particles/whitespace)
  const cjkTokens =
    jd.match(/[\u4E00-\u9FFF\u30A0-\u30FF\uAC00-\uD7AF]{2,8}/g) || [];
  const cjkFreq = new Map<string, number>();
  for (const tok of cjkTokens) {
    if (JD_STOPWORDS.has(tok)) continue;
    cjkFreq.set(tok, (cjkFreq.get(tok) ?? 0) + 1);
  }
  const rankedCjk = [...cjkFreq.entries()].sort((a, b) => b[1] - a[1]);
  for (const [tok] of rankedCjk) {
    addCandidate(tok);
    if (found.length >= limit) return found;
  }

  // 4. Frequent domain nouns/skills (5+ chars) when JD uses plain lowercase text
  const freq = new Map<string, number>();
  const tokens = jdLower.match(LOWERCASE_WORD) || [];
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
  const suggestionCodes: AtsSuggestionCode[] = [];
  const warningCodes: AtsWarningCode[] = [];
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
    warningCodes.push('missingName');
  }
  if (!content.personalInfo.email.trim()) {
    warnings.push('Email address is missing. Applicant tracking systems flag missing contact info.');
    warningCodes.push('missingEmail');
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
  if (!content.personalInfo.summary) {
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

  const overallScore = Math.round(
    parseabilityScore * SCORE_WEIGHTS.parseability +
      xyzScore * SCORE_WEIGHTS.xyzFormula +
      keywordsScore * SCORE_WEIGHTS.keywordMatch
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
    suggestionCodes,
    warningCodes,
    bulletAudits,
    matchedKeywords,
    missingKeywords,
  };
}
