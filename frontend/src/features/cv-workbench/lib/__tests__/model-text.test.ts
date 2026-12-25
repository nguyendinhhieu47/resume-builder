import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { AiChatEvent } from '@/contracts/ai.contract';
import type { ChatProposal } from '../ai-proposal.ts';
import { withModelMarks } from '../model-text.ts';

const LINE = 'Lập báo cáo tài chính cho 12 chi nhánh';
const OTHER = 'Giảm 35% công nợ [quý 4]';
const job = { id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', startDate: '2020-01', company: 'Công ty 7', highlights: [OTHER, LINE] };
const content = { personalInfo: { phone: '0909 123 456', summary: '9 years' }, experience: [job] };

/** As `SynthesizeHeuristic` in the backend writes it. */
const REWRITTEN = `${LINE}, improving [what got better] by [X%] through [how you did it].`;

async function answer(events: AiChatEvent[]) {
  async function* stream() {
    yield* events;
  }
  const out: AiChatEvent[] = [];
  for await (const event of withModelMarks(stream(), content)) out.push(event);
  return {
    deltas: out.flatMap((event) => (event.type === 'delta' ? [event.delta ?? ''] : [])),
    proposal: out.find((event) => event.proposal)?.proposal as ChatProposal | undefined,
    types: out.map((event) => event.type),
  };
}

const proposal = (payload: Record<string, unknown>, kind: ChatProposal['kind'] = 'patch_content') => ({
  id: 'p', kind, toolName: 'patch_cv_content', summary: '', payload, before: { experience: [job] },
});
const chunks = (text: string, provider: string): AiChatEvent[] =>
  (text.match(/[\s\S]{1,48}/g) ?? []).map((delta) => ({ type: 'delta', delta, provider }));
const payload = { experience: [{ ...job, highlights: [OTHER, REWRITTEN] }] };

describe('an answer of the built-in rules', () => {
  const marksOf = async (changes: Record<string, unknown>, kind?: ChatProposal['kind'], provider: AiChatEvent['provider'] = 'builtin') => {
    const { proposal: got } = await answer([{ type: 'proposal', provider, proposal: proposal(changes, kind) }]);
    assert.deepEqual(got?.payload, changes);
    return [got?.isModelText, got?.hasBlanks];
  };

  it('says where it left blanks, but not for those in the person’s own lines', async () => {
    assert.deepEqual(await marksOf(payload), [true, true]);
    assert.deepEqual(await marksOf({ experience: [{ ...job, highlights: [OTHER, 'Built the reports.'] }] }), [true, undefined]);
  });

  it('says that every new text is a model, also one without a blank, but not the settings of the page', async () => {
    const summary = 'Results-driven professional with a proven track record.';
    assert.deepEqual(await marksOf({ personalInfo: { summary } }), [true, undefined]);
    assert.deepEqual(await marksOf({ company: 'Target Company', position: 'Kế toán' }, 'create_application'), [true, undefined]);
    const letter = { content: { paragraphs: ['I have 9 years of experience.'], sender: { phone: '0909 123 456' } } };
    assert.deepEqual(await marksOf(letter, 'create_cover_letter'), [true, undefined]);
    assert.deepEqual(await marksOf({ personalInfo: { summary: '9 years' }, experience: [job] }), [undefined, undefined], 'nothing new');
    assert.deepEqual(await marksOf({ templateId: 'compact-dense', designConfig: { fontSize: 9.5 } }, 'update_design'), [undefined, undefined]);
    assert.deepEqual(await marksOf({ personalInfo: { summary } }, 'patch_content', 'openai'), [undefined, undefined]);
  });

  it('comes in whole lines and complete, however it was cut', async () => {
    const text = `Điểm ATS: 73/100.\n> ${REWRITTEN}\n\n3 việc nên làm`;
    for (const events of [chunks(text, 'builtin'), [...text].map((delta): AiChatEvent => ({ type: 'delta', delta, provider: 'builtin' }))]) {
      const got = await answer([...events, { type: 'done', provider: 'builtin' }]);
      assert.equal(got.deltas.join(''), text);
      assert.ok(got.deltas.slice(0, -1).every((delta) => delta.endsWith('\n')));
      assert.equal(got.types.at(-1), 'done');
      assert.equal((await answer(events)).deltas.join(''), text, 'without an end');
    }
  });
});

it('the answer of an AI is left as it is', async () => {
  const events: AiChatEvent[] = [
    { type: 'proposal', provider: 'openai', proposal: proposal(payload) },
    ...chunks(`> ${REWRITTEN}`, 'openai'),
  ];
  const got = await answer(events);
  assert.deepEqual(got.proposal, events[0].proposal);
  assert.deepEqual(got.deltas, events.slice(1).map((event) => event.delta));
});
