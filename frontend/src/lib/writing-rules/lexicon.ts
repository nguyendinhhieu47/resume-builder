import type { LintField, WritingFindingCode, WritingSeverity } from './types.ts';

export type LexiconKind = 'buzzword' | 'weakOpener' | 'aiCliche' | 'firstPerson';

/** Phrase lists, stored lower-case NFC. Both languages apply to every CV. */
export const WRITING_LEXICON: Record<LexiconKind, { vi: readonly string[]; en: readonly string[] }> = {
  buzzword: {
    vi: [
      'năng động', 'nhiệt huyết', 'nhiệt tình', 'chịu được áp lực cao', 'chịu được áp lực',
      'ham học hỏi', 'cầu tiến', 'có tinh thần trách nhiệm', 'trách nhiệm cao', 'chăm chỉ',
      'trung thực', 'cẩn thận', 'tỉ mỉ', 'hòa đồng', 'nhanh nhẹn', 'tư duy đột phá',
      'làm việc nhóm tốt', 'giao tiếp tốt', 'thích nghi nhanh', 'đam mê',
    ],
    en: [
      'passionate', 'results-driven', 'results-oriented', 'detail-oriented', 'hard-working',
      'hardworking', 'team player', 'self-starter', 'go-getter', 'highly motivated',
      'self-motivated', 'dynamic', 'think outside the box', 'proven track record', 'fast learner',
      'quick learner', 'excellent communication skills', 'strong work ethic', 'rockstar', 'ninja',
      'guru',
    ],
  },
  weakOpener: {
    vi: ['chịu trách nhiệm', 'tham gia', 'hỗ trợ', 'phụ trách', 'được giao', 'làm việc với', 'thực hiện các công việc'],
    en: ['responsible for', 'helped', 'assisted', 'worked on', 'involved in', 'participated in', 'duties included', 'tasked with'],
  },
  aiCliche: {
    vi: ['tận dụng tối đa', 'giá trị vượt trội', 'giải pháp toàn diện', 'đóng vai trò then chốt', 'góp phần không nhỏ', 'hệ sinh thái'],
    en: [
      'spearheaded', 'orchestrated', 'championed', 'leveraged', 'utilized', 'synergy', 'cutting-edge',
      'seamless', 'seamlessly', 'robust', 'innovative', 'pivotal', 'holistic', 'game-changer',
      'world-class', 'state-of-the-art', 'empowered', 'delve',
    ],
  },
  firstPerson: {
    vi: ['tôi', 'mình'],
    en: ['i', 'my', 'me'],
  },
};

export const WRITING_THRESHOLDS = { tooLongWords: 40, placeholderMaxChars: 30 } as const;

export const SEVERITY_BY_CODE: Record<WritingFindingCode, WritingSeverity> = {
  buzzword: 'warning',
  weakOpener: 'warning',
  firstPerson: 'warning',
  aiCliche: 'info',
  tooLong: 'info',
  placeholder: 'todo',
};

export const FIELD_CODES: Record<LintField, readonly WritingFindingCode[]> = {
  bullet: ['buzzword', 'weakOpener', 'firstPerson', 'placeholder', 'aiCliche', 'tooLong'],
  summary: ['buzzword', 'aiCliche', 'firstPerson', 'placeholder'],
  projectDescription: ['buzzword', 'aiCliche', 'firstPerson', 'placeholder'],
  educationBullet: ['buzzword', 'aiCliche', 'placeholder'],
};
