import { WRITING_LEXICON, type LexiconKind } from './lexicon.ts';
import { WRITING_EXAMPLES, WRITING_RULES } from './rules.ts';

export type WritingPromptLang = 'en' | 'vi';
export type WritingPromptMode = 'brief' | 'full';

const HEADER: Record<WritingPromptLang, string> = {
  en: 'CV writing rules (EzCV). Always write in the same language as the CV.',
  vi: 'Quy tắc viết CV (EzCV). Luôn viết bằng cùng ngôn ngữ với CV (same language as the CV).',
};

const LEXICON_LABEL: Record<WritingPromptLang, Record<LexiconKind, string>> = {
  en: {
    buzzword: 'Buzzwords to avoid',
    weakOpener: 'Weak bullet openers to avoid',
    aiCliche: 'Overused words to avoid',
    firstPerson: 'First-person words to avoid',
  },
  vi: {
    buzzword: 'Từ sáo rỗng cần tránh',
    weakOpener: 'Cách mở đầu yếu cần tránh',
    aiCliche: 'Từ bị lạm dụng cần tránh',
    firstPerson: 'Từ ngôi thứ nhất cần tránh',
  },
};

function firstSentence(text: string): string {
  const end = text.search(/[.!?](\s|$)/);
  return end === -1 ? text : text.slice(0, end + 1);
}

/**
 * The writing rules as instructions for an AI writer. `brief` fits a system prompt or MCP server
 * instructions; `full` adds every rule in full, the phrase lists and examples.
 */
export function buildWritingRulesPrompt(lang: WritingPromptLang, mode: WritingPromptMode): string {
  const example = WRITING_EXAMPLES.find((e) => e.lang === lang) ?? WRITING_EXAMPLES[0];
  if (mode === 'brief') {
    return [
      HEADER[lang],
      ...WRITING_RULES.map((r) => `${r.id} ${r.title[lang]}: ${firstSentence(r.text[lang])}`),
      `Example: "${example.bad}" -> "${example.good}"`,
    ].join('\n');
  }

  const lines = [HEADER[lang], ''];
  for (const r of WRITING_RULES) lines.push(`${r.id} ${r.title[lang]}: ${r.text[lang]}`);
  lines.push('');
  for (const kind of Object.keys(WRITING_LEXICON) as LexiconKind[]) {
    const { vi, en } = WRITING_LEXICON[kind];
    lines.push(`${LEXICON_LABEL[lang][kind]}: ${[...vi, ...en].join('; ')}`);
  }
  lines.push('');
  for (const e of WRITING_EXAMPLES) lines.push(`Example (${e.lang}): "${e.bad}" -> "${e.good}"`);
  return lines.join('\n');
}
