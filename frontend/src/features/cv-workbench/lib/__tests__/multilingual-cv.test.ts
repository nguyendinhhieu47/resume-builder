import assert from 'node:assert/strict';
import test from 'node:test';
import { SUPPORTED_LOCALES } from '../../../../i18n/locales.ts';
import { getDocumentPdfLabels } from '../../../../lib/pdf-engine/pdf-labels.ts';
import {
  keepContactItemTogether,
  packContactLines,
} from '../../../../lib/pdf-engine/contact-layout.ts';
import { combinedPdfFonts, detectCjkFontPack } from '../../../../lib/pdf-engine/forme-client.ts';
import { getIndustryCopy, isBuiltInDefaultSectionTitle, resolveSectionHeading } from '../../../../lib/resume-presets.ts';
import { createStarterCvForIndustry } from '../../../../lib/starter-cv.ts';
import {
  auditBulletPoint,
  evaluateAtsCompliance,
  extractDomainKeywordsFromJd,
} from '../ats-evaluator.ts';
import { BLANK_CV } from '../cv-history-reducer.ts';

test('getDocumentPdfLabels provides localized section headings and Present labels for all 6 locales', () => {
  for (const locale of SUPPORTED_LOCALES) {
    const labels = getDocumentPdfLabels(locale);
    assert.ok(labels.experience.trim().length > 0);
    assert.ok(labels.education.trim().length > 0);
    assert.ok(labels.skills.trim().length > 0);
    assert.ok(labels.present.trim().length > 0);
    assert.ok(labels.pagePattern.includes('{page}') && labels.pagePattern.includes('{total}'));
  }

  assert.equal(getDocumentPdfLabels('ja').present, '現在');
  assert.equal(getDocumentPdfLabels('ko').present, '현재');
  assert.equal(getDocumentPdfLabels('zh-CN').present, '至今');
  assert.equal(getDocumentPdfLabels('vi').present, 'Hiện tại');
});

test('bold Chinese, Japanese and Korean text has a font of its own', () => {
  const { fonts } = combinedPdfFonts('serif', 'cjk-jp');
  const cjk = fonts.filter(({ family }) => family === 'EzcvCjkJp');
  assert.deepEqual(cjk.map(({ src, fontWeight, fontStyle }) => [src, fontWeight, fontStyle]), [
    ['/api/fonts/cjk-jp?v=3', 'normal', 'normal'],
    ['/api/fonts/cjk-jp-bold?v=3', 'bold', 'normal'],
    ['/api/fonts/cjk-jp?v=3', 'normal', 'italic'],
  ]);
});

test('detectCjkFontPack lazy-selects font packs strictly for CJK documents or scripts', () => {
  assert.equal(detectCjkFontPack('Senior Backend Engineer React TypeScript', 'en'), null);
  assert.equal(detectCjkFontPack('Kỹ sư phần mềm tại TP.HCM', 'vi'), null);

  assert.equal(detectCjkFontPack('Hello', 'ja'), 'cjk-jp');
  assert.equal(detectCjkFontPack('Hello', 'ko'), 'cjk-kr');
  assert.equal(detectCjkFontPack('Hello', 'zh-CN'), 'cjk-sc');
  assert.equal(detectCjkFontPack('Hello', 'zh-TW'), 'cjk-tc');

  // Script auto-detection when documentLanguage is English or unspecified
  assert.equal(detectCjkFontPack('バックエンドエンジニアとしてAPIを開発'), 'cjk-jp');
  assert.equal(detectCjkFontPack('백엔드 엔지니어 서비스 설계 및 개발'), 'cjk-kr');
  assert.equal(detectCjkFontPack('负责后端架构设计与性能优化'), 'cjk-sc');
});

test('createStarterCvForIndustry generates language-authentic starter CVs for all 6 locales', () => {
  for (const locale of SUPPORTED_LOCALES) {
    const starter = createStarterCvForIndustry('tech', locale);
    assert.equal(starter.designConfig.documentLanguage, locale);
    assert.ok(starter.content.personalInfo.fullName.length > 0);
    assert.ok(starter.content.experience.length > 0);
    assert.ok(starter.content.experience[0].highlights.length > 0);
  }
});

test('multilingual ATS evaluator detects Vietnamese, Chinese, Japanese, and Korean action verbs & metrics', () => {
  const viBullet = auditBulletPoint('Xây dựng hệ thống thanh toán giảm 45% độ trễ xử lý.');
  assert.equal(viBullet.hasActionVerb, true);
  assert.equal(viBullet.hasMetric, true);
  assert.equal(viBullet.score, 100);
  assert.equal(viBullet.feedbackCode, 'strong');

  const jaBullet = auditBulletPoint('設計したマイクロサービスにより応答速度を40%改善しました。');
  assert.equal(jaBullet.hasActionVerb, true);
  assert.equal(jaBullet.hasMetric, true);
  assert.equal(jaBullet.score, 100);

  const koBullet = auditBulletPoint('구축한 분산 캐시 아키텍처로 처리량을 3x 향상시켰습니다.');
  assert.equal(koBullet.hasActionVerb, true);
  assert.equal(koBullet.hasMetric, true);
  assert.equal(koBullet.score, 100);

  const zhBullet = auditBulletPoint('主导分布式网关重构，服务可用性达到99.95%并节省30%成本。');
  assert.equal(zhBullet.hasActionVerb, true);
  assert.equal(zhBullet.hasMetric, true);
  assert.equal(zhBullet.score, 100);
});

test('extractDomainKeywordsFromJd and evaluateAtsScore emit structured codes for CJK and English JDs', () => {
  const jdTerms = extractDomainKeywordsFromJd(
    'Requirements: Kubernetes, Go, Rust, マイクロサービス, 分散システム, 대용량'
  );
  assert.ok(jdTerms.some((t) => t.toLowerCase() === 'kubernetes'));

  const result = evaluateAtsCompliance(BLANK_CV, 'Looking for Rust and Kubernetes experience');
  assert.ok(result.warningCodes.includes('missingName'));
  assert.ok(result.warningCodes.includes('missingEmail'));
  assert.ok(result.suggestionCodes.some((s) => s.code === 'missingSummary'));
});

test('resolveSectionHeading translates built-in saved defaults while keeping custom titles', () => {
  const designWithSavedDefaults = {
    ...BLANK_CV.designConfig,
    paperSize: 'a4' as const,
    fontSize: 10.5,
    lineHeight: 0.62,
    marginMm: 16,
    sectionTitles: {
      education: 'Education',
      experience: 'Work Experience',
      certifications: 'Accredited Credentials',
    },
  };

  assert.equal(isBuiltInDefaultSectionTitle('education', 'Education'), true);
  assert.equal(isBuiltInDefaultSectionTitle('certifications', 'Accredited Credentials'), false);

  assert.equal(
    resolveSectionHeading('education', designWithSavedDefaults, 'Học vấn', 'vi'),
    'Học vấn'
  );
  assert.equal(
    resolveSectionHeading('experience', designWithSavedDefaults, '工作经历', 'zh-CN'),
    '工作经历'
  );
  assert.equal(
    resolveSectionHeading('certifications', designWithSavedDefaults, '资格证书', 'zh-CN'),
    'Accredited Credentials'
  );
});

test('CJK industry copy overrides return localized section headings without English leaks', () => {
  const academicZh = getIndustryCopy('academic', 'zh-CN').sectionHeadings;
  assert.equal(academicZh?.education, '教育背景与学术资历');
  assert.equal(academicZh?.certifications, '执业资格与专业证书');
  assert.equal(academicZh?.awards, '荣誉奖项与科研基金');

  const businessJa = getIndustryCopy('business', 'ja').sectionHeadings;
  assert.equal(businessJa?.summary, '職務要約・エグゼクティブサマリー');
  assert.equal(businessJa?.experience, '職務経歴');
});

test('getDocumentPdfLabels includes non-empty localized fluency labels for all 6 locales', () => {
  const levels = ['native', 'fluent', 'professional', 'intermediate', 'elementary'] as const;
  for (const locale of SUPPORTED_LOCALES) {
    const labels = getDocumentPdfLabels(locale);
    for (const level of levels) {
      assert.ok(
        labels.fluency[level] && labels.fluency[level].trim().length > 0,
        `Missing fluency.${level} for ${locale}`
      );
    }
  }
  assert.equal(getDocumentPdfLabels('zh-CN').fluency.native, '母语');
  assert.equal(getDocumentPdfLabels('vi').fluency.professional, 'Giao tiếp công việc');
});

test('keepContactItemTogether glues labels and compact phone numbers with non-breaking spaces', () => {
  assert.equal(keepContactItemTogether('LinkedIn: @123123123'), 'LinkedIn:\u00A0@123123123');
  assert.equal(
    keepContactItemTogether('GitHub: @nguyendinhhieu47'),
    'GitHub:\u00A0@nguyendinhhieu47'
  );
  assert.equal(keepContactItemTogether('+84 819 530 009'), '+84\u00A0819\u00A0530\u00A0009');
});

test('packContactLines wraps contacts cleanly without trailing separators or split labels', () => {
  const sampleContacts = [
    'nguyendinhhieu47dev@gmail.com',
    '+84 819 530 009',
    'GitHub: @nguyendinhhieu47',
    'LinkedIn: @123',
    'LinkedIn',
    'LinkedIn: @123123123',
    'Portfolio',
  ];

  // Narrow right-aligned column (split-row ~225pt)
  const narrowLines = packContactLines(sampleContacts.slice(0, 3), {
    maxWidthPt: 225,
    fontSize: 8.3,
    fontCategory: 'serif',
    separator: '  •  ',
  });
  assert.ok(narrowLines.length >= 2);
  for (const row of narrowLines) {
    const joined = row.join('  •  ');
    assert.ok(!joined.startsWith('•') && !joined.endsWith('•'));
  }
  assert.deepEqual(narrowLines.flat(), sampleContacts.slice(0, 3).map(keepContactItemTogether));

  // Wide centered header (~500pt)
  const wideLines = packContactLines(sampleContacts, {
    maxWidthPt: 500,
    fontSize: 8.8,
    fontCategory: 'serif',
    separator: '  •  ',
  });
  assert.ok(wideLines.length >= 2);
  for (const row of wideLines) {
    const joined = row.join('  •  ');
    assert.ok(!joined.startsWith('•') && !joined.endsWith('•'));
  }
  assert.deepEqual(wideLines.flat(), sampleContacts.map(keepContactItemTogether));
});
