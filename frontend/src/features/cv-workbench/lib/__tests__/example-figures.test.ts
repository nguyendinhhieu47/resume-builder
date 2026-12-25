import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { AiChatEvent } from '@/contracts/ai.contract';
import type { ChatProposal } from '../ai-proposal.ts';
import { withoutInventedFigures } from '../example-figures.ts';

const LINE = 'Lập báo cáo tài chính cho 12 chi nhánh';
const OTHER = 'Giảm 35% công nợ';
const job = { id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', startDate: '2020-01', company: 'Công ty 7', highlights: [OTHER, LINE] };
const question = { content: { personalInfo: { phone: '0909 123 456', summary: '9 years' }, experience: [job] }, focus: { text: LINE }, locale: 'vi' };

/** As `SynthesizeHeuristic` in the backend writes it. */
const REWRITTEN = `Engineered and optimized ${LINE.toLowerCase()}, improving system throughput by 35% and reducing P95 latency through targeted refactoring.`;
const FIXED = REWRITTEN.replace('35%', '[số liệu]');

async function answer(events: AiChatEvent[], asked: Parameters<typeof withoutInventedFigures>[1] = question) {
  async function* stream() {
    yield* events;
  }
  const out: AiChatEvent[] = [];
  for await (const event of withoutInventedFigures(stream(), asked)) out.push(event);
  return {
    text: out.map((event) => event.delta ?? '').join(''),
    proposal: out.find((event) => event.proposal)?.proposal as ChatProposal | undefined,
    types: out.map((event) => event.type),
  };
}

const proposal = (payload: Record<string, unknown>, kind: ChatProposal['kind'] = 'patch_content') => ({
  id: 'p', kind, toolName: 'patch_cv_content', summary: '', payload, before: { experience: [job] },
});
const chunks = (text: string, provider: string): AiChatEvent[] =>
  (text.match(/[\s\S]{1,48}/g) ?? []).map((delta) => ({ type: 'delta', delta, provider }));

describe('an answer of the built-in rules', () => {
  const payload = { experience: [{ ...job, highlights: [OTHER, REWRITTEN] }] };

  it('has a gap where it made a figure up, and says so', async () => {
    const { proposal: got } = await answer([{ type: 'proposal', provider: 'builtin', proposal: proposal(payload) }]);
    assert.deepEqual(got?.payload, { experience: [{ ...job, highlights: [OTHER, FIXED] }] });
    assert.equal(got?.hasExamples, true);
  });

  it('has the same gap in its text, also when the figure comes in two pieces', async () => {
    const text = `Điểm ATS: 73/100.\n> ${REWRITTEN}\n\n3 việc nên làm`;
    for (const events of [chunks(text, 'builtin'), [...text].map((delta): AiChatEvent => ({ type: 'delta', delta, provider: 'builtin' }))]) {
      const got = await answer([...events, { type: 'done', provider: 'builtin' }]);
      assert.equal(got.text, `Điểm ATS: 73/100.\n> ${FIXED}\n\n3 việc nên làm`);
      assert.equal(got.types.at(-1), 'done');
    }
  });

  it('keeps every other kind of figure it makes up out as well', async () => {
    const lines = ['overhead by 40% while maintaining 99.95% reliability', 'velocity by 2x via CI/CD'];
    const { proposal: got } = await answer([
      { type: 'proposal', provider: 'builtin', proposal: proposal({ experience: [{ ...job, highlights: lines }] }) },
    ]);
    assert.deepEqual((got?.payload.experience as (typeof job)[])[0].highlights, [
      'overhead by [số liệu] while maintaining [số liệu] reliability',
      'velocity by [số liệu] via CI/CD',
    ]);
  });

  it('leaves a letter its figures from the CV', async () => {
    const letter = { content: { paragraphs: ['I have 9 years of experience.'], sender: { phone: '0909 123 456' } } };
    const { proposal: got } = await answer([
      { type: 'proposal', provider: 'builtin', proposal: proposal(letter, 'create_cover_letter') },
    ]);
    assert.deepEqual(got?.payload, letter);
    assert.equal(got?.hasExamples, undefined);
    assert.equal(got?.isModelText, true);
  });

  it('says that every new text is a model, also one without a figure, but not the settings of the page', async () => {
    const summary = 'Results-driven professional with a proven track record.';
    const markOf = async (payload: Record<string, unknown>, kind?: ChatProposal['kind'], provider: AiChatEvent['provider'] = 'builtin') =>
      (await answer([{ type: 'proposal', provider, proposal: proposal(payload, kind) }])).proposal?.isModelText;
    assert.equal(await markOf({ personalInfo: { summary } }), true);
    assert.equal(await markOf(payload), true);
    assert.equal(await markOf({ company: 'Target Company', position: 'Kế toán' }, 'create_application'), true);
    assert.equal(await markOf({ personalInfo: { summary: '9 years' }, experience: [job] }), undefined, 'nothing new');
    assert.equal(await markOf({ templateId: 'compact-dense', designConfig: { fontSize: 9.5 } }, 'update_design'), undefined);
    assert.equal(await markOf({ personalInfo: { summary } }, 'patch_content', 'openai'), undefined);
  });

  it('writes the gap in the language of the reader', async () => {
    const gap = async (locale: string) => (await answer(chunks('> by 35%', 'builtin'), { ...question, locale })).text;
    assert.deepEqual(await Promise.all(['en', 'ja'].map(gap)), ['> by [number]', '> by [数値]']);
  });
});

it('the answer of an AI is left as it is', async () => {
  const payload = { experience: [{ ...job, highlights: [REWRITTEN] }] };
  const events: AiChatEvent[] = [
    { type: 'proposal', provider: 'openai', proposal: proposal(payload) },
    ...chunks(`> ${REWRITTEN}`, 'openai'),
  ];
  const got = await answer(events);
  assert.deepEqual(got.proposal, events[0].proposal);
  assert.equal(got.text, `> ${REWRITTEN}`);
});
