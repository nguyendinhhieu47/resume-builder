import assert from 'node:assert/strict';
import test from 'node:test';
import type { CvDetail } from '../../../../contracts/cv.contract.ts';
import { registerSourceResolver } from '../../../../lib/workspace/__tests__/browser-env.ts';
import type { ChatProposal } from '../ai-proposal.ts';
import type { ChatMessage } from '../chat-history-store.ts';

registerSourceResolver();
const { contentForAi } = await import('../ai-content.ts');
const { proposalView } = await import('../ai-proposal.ts');
const { applyInChat, findProposal, undoInChat, undosIn } = await import('../proposal-history.ts');

const E1 = '11111111-1111-4111-8111-111111111111';
const E2 = '22222222-2222-4222-8222-222222222222';
const job = (id: string, company: string, highlights: string[]) => ({
  id, company, position: 'Kỹ sư', location: '', startDate: '2022-01', endDate: null, isCurrentRole: true, highlights, hidden: false,
});
const skill = (name: string, keywords: string[]) => ({ name, category: name, keywords, hidden: false });
const LINES = ['Viết API đơn hàng', 'Trực hệ thống ban đêm', 'Hướng dẫn hai bạn mới', 'Giảm chi phí máy chủ'];
const cv = {
  id: 'cv', title: 'CV', slug: 'cv', templateId: 'harvard-ats-clean', status: 'draft', atsScore: 1, createdAt: '', updatedAt: '',
  designConfig: { paperSize: 'a4', fontSize: 10.5, lineHeight: 0.62, marginMm: 16 },
  content: {
    personalInfo: { fullName: 'An', title: 'Kỹ sư', email: 'an@b.co', summary: 'Tóm tắt gốc' },
    profiles: [], education: [], projects: [], certifications: [], awards: [], interests: [], volunteer: [], references: [],
    experience: [job(E1, 'Acme', LINES), job(E2, 'Beta', ['Sửa lỗi'])],
    skills: [skill('Ngôn ngữ', ['Go']), skill('Giao diện', ['React']), skill('Dữ liệu', ['SQL'])],
  },
} as unknown as CvDetail;

/** The chat and the CV as the panel holds them. */
class Story {
  messages: ChatMessage[] = [];
  cv: CvDetail;
  constructor(start: CvDetail = cv) {
    this.cv = start;
  }
  /** Asks for a change made from the CV of now, as the server does. */
  propose(payload: Record<string, unknown>, kind: ChatProposal['kind'] = 'patch_content'): string {
    const id = `m${this.messages.length + 1}`;
    const content = contentForAi(this.cv.content) as unknown as Record<string, unknown>;
    const before = Object.fromEntries(Object.keys(payload).map((key) => [key, content[key] ?? null]));
    // The server numbers proposals per message, so every message has a prop_1.
    const proposal: ChatProposal = { id: 'prop_1', kind, toolName: 't', summary: 's', status: 'pending', payload, before };
    this.messages = [...this.messages, { id, role: 'assistant', text: '', proposals: [proposal] }];
    return id;
  }
  apply(id: string) {
    const result = applyInChat(this.messages, id, 'prop_1', this.cv);
    assert.ok(result);
    // As stored and read again.
    this.messages = JSON.parse(JSON.stringify(result.messages));
    this.cv = result.cv;
    return id;
  }
  undo(id: string) {
    const result = undoInChat(this.messages, id, 'prop_1', this.cv);
    assert.ok(result);
    this.messages = JSON.parse(JSON.stringify(result.messages));
    this.cv = result.takeBack(this.cv);
    return { originals: result.view.originals.length > 0, reworked: result.view.reworked.length > 0 };
  }
  view = (id: string) => proposalView(findProposal(this.messages, id, 'prop_1')!, this.cv, undosIn(this.messages));
  state = (id: string) => `${this.view(id).state}${this.view(id).canUndo ? '+undo' : ''}`;
  edit(change: (content: CvDetail['content']) => void) {
    this.cv = structuredClone(this.cv);
    change(this.cv.content);
  }
  summary = (text: string) => this.apply(this.propose({ personalInfo: { summary: text } }));
  lines = (highlights: string[]) => {
    const [first, ...rest] = this.cv.content.experience;
    return this.apply(this.propose({ experience: [{ ...first, highlights }, ...rest] }));
  };
  get text() {
    return this.cv.content.personalInfo.summary;
  }
  get highlights() {
    return this.cv.content.experience[0].highlights;
  }
}
const originals = (story: Story, id: string) => story.view(id).originals.flatMap((g) => g.rows.map((r) => r.before));
const reworked = (story: Story, id: string) => story.view(id).reworked.flatMap((g) => g.rows.map((r) => r.after));
const ALL_BACK = { originals: false, reworked: false };
const AI = ['Xây 12 dịch vụ', 'Giữ hệ thống chạy', 'Kèm cặp nhân sự', 'Tiết kiệm ngân sách'];

test('lines the person moved after the AI rewrote them all get their own words back', () => {
  for (const order of [[2, 0, 1, 3], [3, 2, 1, 0], [1, 0, 3, 2]]) {
    const story = new Story();
    const id = story.lines(AI);
    story.edit((c) => void (c.experience[0].highlights = order.map((i) => AI[i])));
    assert.deepEqual(story.undo(id), ALL_BACK);
    assert.deepEqual(story.highlights, order.map((i) => LINES[i]));
  }
});

test('a single rewritten line can be undone wherever the person moved it', () => {
  for (const order of [[2, 0, 1, 3], [0, 1, 3, 2], [0, 2, 1, 3]]) {
    const story = new Story();
    const id = story.lines(LINES.with(2, AI[2]));
    story.edit((c) => void (c.experience[0].highlights = order.map((i) => LINES.with(2, AI[2])[i])));
    assert.equal(story.state(id), 'applied+undo');
    story.undo(id);
    assert.deepEqual(story.highlights, order.map((i) => LINES[i]));
  }
});

test('skills, which have no ids, are found again after a move', () => {
  const story = new Story();
  const [a, b, c] = cv.content.skills;
  const id = story.apply(story.propose({ skills: [a, { ...b, keywords: ['React', 'Vue'] }, c] }));
  story.edit((content) => void content.skills.reverse());
  assert.equal(story.state(id), 'applied+undo');
  story.undo(id);
  assert.deepEqual(story.cv.content.skills.map((s) => s.keywords), [['SQL'], ['React'], ['Go']]);
});

test('an AI line the person changed stays, by one letter or completely, and so does its deletion', () => {
  const [a, b, c, d] = AI;
  const [o1, o2, o3, o4] = LINES;
  for (const [typed, left] of [
    [[`${c}.`, a, b, d], [`${c}.`, o1, o2, o4]], // Moved as well.
    [[a, b, 'Quản lý kho', d], [o1, o2, 'Quản lý kho', o4]],
    [[a, b, d], [o1, o2, o4]],
  ]) {
    const story = new Story();
    const id = story.lines(AI);
    story.edit((content) => void (content.experience[0].highlights = typed));
    assert.deepEqual(originals(story, id), []); // Undo can still bring the others back.
    assert.deepEqual(story.undo(id), { originals: true, reworked: false });
    assert.deepEqual(story.highlights, left);
    assert.equal(story.view(id).canUndo, false);
    assert.deepEqual(originals(story, id), [o3]);
    // Typed back by hand: nothing is missing any more.
    story.edit((content) => void content.experience[0].highlights.push(o3));
    assert.deepEqual(originals(story, id), []);
  }
});

test('with nothing of the AI’s own left there is nothing to undo, and the original is on the card', () => {
  for (const typed of ['Kỹ sư có bảy năm kinh nghiệm', 'Hoàn toàn khác', '']) {
    const story = new Story();
    const id = story.summary('Kỹ sư có năm năm kinh nghiệm');
    story.edit((c) => void (c.personalInfo.summary = typed));
    assert.equal(story.state(id), 'pending');
    assert.deepEqual(originals(story, id), ['Tóm tắt gốc']);
  }
});

test('a line the AI added and the person changed stays, and both the message and the card say so', () => {
  const story = new Story();
  const id = story.lines([AI[0], ...LINES.slice(1), 'Dẫn dắt nhóm năm kỹ sư']);
  story.edit((c) => void (c.experience[0].highlights[4] = 'Dẫn dắt nhóm sáu kỹ sư'));
  assert.deepEqual(story.undo(id), { originals: false, reworked: true });
  assert.deepEqual(story.highlights, [...LINES, 'Dẫn dắt nhóm sáu kỹ sư']);
  assert.deepEqual(reworked(story, id), ['Dẫn dắt nhóm sáu kỹ sư']);
  story.edit((c) => void c.experience[0].highlights.pop());
  assert.deepEqual(reworked(story, id), []);
});

test('an original stays on the card when the proposal is applied and undone again', () => {
  const story = new Story();
  const id = story.lines(AI);
  story.edit((c) => void c.experience[0].highlights.splice(1, 1));
  story.undo(id);
  assert.deepEqual(originals(story, id), [LINES[1]]);
  story.apply(id);
  assert.deepEqual(originals(story, id), [LINES[1]]); // It is not in the CV, and undo does not bring it.
  assert.equal(story.undo(id).originals, true);
  assert.deepEqual(originals(story, id), [LINES[1]]);
  story.edit((c) => void c.experience[0].highlights.push(LINES[1]));
  assert.deepEqual(originals(story, id), []);
});

test('an original is looked for where it belongs, and can be a number or a date', () => {
  const story = new Story(structuredClone(cv));
  story.edit((c) => {
    c.experience[0].highlights = ['Sửa lỗi']; // The other job has the same line, and the same start.
    c.skills[0].level = 3;
    c.skills[1].level = 3;
  });
  const [a, b] = story.cv.content.experience;
  const [s, ...rest] = story.cv.content.skills;
  const id = story.apply(story.propose({
    experience: [{ ...a, startDate: '2021-01', highlights: ['Xử lý bốn mươi sự cố'] }, b], skills: [{ ...s, level: 5 }, ...rest],
  }));
  story.edit((c) => {
    c.experience[0].highlights = ['Khác hẳn'];
    c.experience[0].startDate = '2020-09';
    c.skills[0].level = 4;
  });
  assert.equal(story.state(id), 'pending');
  assert.deepEqual(story.view(id).originals.map(({ entry, rows }) => [entry, ...rows.map((r) => r.before)]), [
    ['Kỹ sư – Acme', '2022-01', 'Sửa lỗi'], ['Ngôn ngữ', 3],
  ]);
});

test('a skipped proposal is taken back without touching the CV', () => {
  const story = new Story();
  const id = story.lines(AI);
  story.edit((c) => void c.experience[0].highlights.splice(2, 1));
  story.undo(id);
  const { cv: now } = story;
  story.messages[0].proposals![0].status = 'rejected';
  assert.equal(undoInChat(story.messages, id, 'prop_1', now)?.takeBack(now), now);
  assert.deepEqual(originals(story, id), []); // Skipping dismisses them.
});

/** Undoes what can be undone, in the given order, until nothing is left to undo. */
function undoAll(story: Story, ids: string[]) {
  for (let done = false; !done; ) {
    done = true;
    for (const id of ids.filter((i) => story.view(i).canUndo)) {
      story.undo(id);
      done = false;
      assert.equal(story.view(id).canUndo, false);
    }
  }
}

test('of two proposals for one field the one that shows can be undone, and then the other', () => {
  const story = new Story();
  const [one, two] = [story.summary('Bản một của AI'), story.summary('Ngắn hơn hẳn')];
  assert.deepEqual([one, two].map(story.state), ['pending', 'applied+undo']);
  assert.deepEqual(story.undo(two), ALL_BACK);
  assert.equal(story.text, 'Bản một của AI');
  assert.deepEqual([one, two].map(story.state), ['applied+undo', 'pending']);
  assert.deepEqual(story.undo(one), ALL_BACK);
  assert.equal(story.text, 'Tóm tắt gốc');
  assert.deepEqual([one, two].map(story.state), ['pending', 'pending']);
});

test('undoing a later proposal does not bring back the text of an earlier one that was undone', () => {
  const story = new Story();
  const first = story.lines(AI);
  const second = story.lines(AI.with(1, 'Ngắn hơn hẳn')); // On top of one line of four.
  assert.equal(story.undo(first).originals, true); // The original of that line waits below the second.
  assert.deepEqual(story.highlights, LINES.with(1, 'Ngắn hơn hẳn'));
  assert.deepEqual(originals(story, first), [LINES[1]]);
  story.undo(second);
  assert.deepEqual(story.highlights, LINES);
  assert.deepEqual([originals(story, first), originals(story, second)], [[], []]);
});

test('a line added by the first, dropped by the second and brought back by its undo can still be undone', () => {
  const story = new Story();
  story.edit((c) => void (c.experience[0].highlights = ['Wrote the order API']));
  const ids = [['Wrote the order API', 'Led a team of five engineers'], ['Built twelve services'], ['Runs payments at scale']].map(story.lines);
  undoAll(story, ids.toReversed());
  assert.deepEqual(story.highlights, ['Wrote the order API']);
});

test('an AI entry the person changed is still told when it waited below a later proposal', () => {
  const story = new Story();
  const { experience } = story.cv.content;
  const first = story.apply(story.propose({
    personalInfo: { summary: 'Bản của AI' }, experience: [...experience, job(uuid(9), 'AI Corp', ['Dòng của AI'])],
  }));
  story.edit((c) => void c.experience[2].highlights.push('Dòng tự viết'));
  const second = story.apply(story.propose({ experience }));
  assert.equal(story.state(first), 'applied+undo');
  story.undo(first);
  story.undo(second);
  assert.deepEqual(story.cv.content.experience[2].highlights, ['Dòng của AI', 'Dòng tự viết']);
  assert.equal(story.view(first).reworked.length, 1);
});

test('a group of skills is known by its name, also with every skill in it rewritten', () => {
  const story = new Story();
  const [first, ...rest] = story.cv.content.skills;
  const id = story.apply(story.propose({ skills: [...rest, { ...first, keywords: ['Hoàn toàn khác'] }] }));
  story.edit((c) => void c.skills.at(-1)!.keywords.push('Tự thêm'));
  story.undo(id);
  const group = story.cv.content.skills.filter(({ name }) => name === first.name);
  assert.equal(group.length, 1);
  assert.deepEqual([...group[0].keywords].sort(), [...first.keywords, 'Tự thêm'].sort());
});

test('an AI line the person deleted does not come back when an older proposal is undone', () => {
  for (const order of [[0, 1, 2], [1, 0, 2], [2, 1, 0]]) {
    const story = new Story();
    story.edit((c) => void (c.experience[0].highlights = ['Wrote the order API']));
    const ids = [story.lines(['Built twelve services']), story.lines(['Runs payments at scale', 'Led a team of five engineers'])];
    story.edit((c) => void c.experience[0].highlights.pop());
    ids.push(story.lines(['Owns the payment platform']));
    for (const i of [...order, ...order, ...order]) {
      if (story.view(ids[i]).canUndo) story.undo(ids[i]);
      assert.ok(!story.highlights.includes('Led a team of five engineers'));
    }
    assert.deepEqual(story.highlights, ['Wrote the order API']);
  }
});

test('undoing the first of two proposals leaves what the second changed elsewhere, and its undo', () => {
  const story = new Story();
  const first = story.lines(AI);
  const [a, b] = story.cv.content.experience;
  const second = story.apply(story.propose({ experience: [a, { ...b, highlights: ['Sửa nhanh 40 lỗi'] }] }));
  story.edit((c) => void (c.experience[1].company = 'Beta VN'));
  story.undo(first);
  assert.deepEqual(story.highlights, LINES);
  assert.deepEqual(story.cv.content.experience[1].highlights, ['Sửa nhanh 40 lỗi']);
  assert.equal(story.state(second), 'applied+undo');
  story.edit((c) => void (c.experience[0].highlights[0] = 'Viết API đơn hàng và kho'));
  assert.deepEqual(story.undo(second), ALL_BACK);
  assert.deepEqual(story.cv.content.experience[1].highlights, ['Sửa lỗi']);
  assert.equal(story.cv.content.experience[1].company, 'Beta VN');
  assert.equal(story.highlights[0], 'Viết API đơn hàng và kho');
});

test('design and template: two in a row in both orders, and the person’s own choice stays', () => {
  for (const start of [cv, { ...cv, designConfig: undefined }]) {
    for (const order of [[0, 1], [1, 0]]) {
      const story = new Story(start);
      const ids = [
        story.apply(story.propose({ designConfig: { fontSize: 9.5 } }, 'update_design')),
        story.apply(story.propose({ designConfig: { fontSize: 9 } }, 'update_design')),
      ];
      undoAll(story, order.map((i) => ids[i]));
      assert.deepEqual(story.cv.designConfig, start.designConfig ?? {});
      assert.ok(ids.every((id) => story.state(id) === 'pending'));
    }
  }
  const story = new Story();
  const id = story.apply(story.propose({ templateId: 'compact-dense' }, 'update_design'));
  story.cv = { ...story.cv, templateId: 'modern-split' };
  assert.equal(story.view(id).canUndo, false);
});

test('a proposal taken back with the editor’s undo does not come back with a later one', () => {
  const story = new Story();
  const before = story.cv;
  const first = story.summary('Bản một của AI');
  story.cv = before;
  const second = story.summary('Bản hai của AI');
  assert.equal(story.state(first), 'pending');
  story.undo(second);
  assert.equal(story.text, 'Tóm tắt gốc');
});

test('a proposal below a later one says so, and only while undoing what came after brings its undo back', () => {
  const story = new Story();
  const ids = ['Bản một của AI', 'Ngắn hơn hẳn', 'Viết lại lần cuối'].map(story.summary);
  const covered = () => ids.map((id) => story.view(id).isCovered);
  assert.deepEqual(covered(), [true, true, false]);
  story.undo(ids[2]);
  assert.deepEqual(covered(), [true, false, false]); // The third is offered again, nothing lies on it.
  story.undo(ids[1]);
  assert.deepEqual(covered(), [false, false, false]);
  assert.equal(story.state(ids[0]), 'applied+undo');

  // Replaced by the person and not by a later proposal; one on another part covers nothing.
  story.edit((c) => void (c.personalInfo.summary = 'Hoàn toàn khác'));
  story.lines(AI);
  assert.deepEqual([story.state(ids[0]), ...covered()], ['pending', false, false, false]);
});

test('no undo comes back for a text the person had changed before the later proposal', () => {
  const story = new Story();
  const first = story.summary('Kỹ sư có năm năm kinh nghiệm');
  story.edit((c) => void (c.personalInfo.summary = 'Kỹ sư có bảy năm kinh nghiệm'));
  story.summary('Ngắn hơn hẳn');
  assert.equal(story.view(first).isCovered, false);
});

test('“you changed it” is said of what the person changed, not of what a later proposal changed', () => {
  const added = 'Dẫn dắt nhóm năm kỹ sư';
  const later = 'Dẫn dắt nhóm năm kỹ sư và hai thực tập sinh';
  const story = new Story();
  const first = story.lines([...LINES, added]);
  const second = story.lines([...LINES, later]);
  assert.deepEqual([reworked(story, first), story.view(first).isCovered], [[], true]);
  story.edit((c) => void (c.experience[0].highlights[4] = `${later}.`));
  assert.deepEqual([reworked(story, first), story.view(first).isCovered], [[`${later}.`], false]);
  assert.deepEqual(reworked(story, second), []); // It had only reworded a line.

  // The same for a whole entry, and for the message after undoing the first.
  const other = new Story();
  const { experience } = other.cv.content;
  const id = other.apply(other.propose({ personalInfo: { summary: 'Bản của AI' }, experience: [...experience, job(uuid(9), 'AI Corp', ['Dòng của AI'])] }));
  other.apply(other.propose({ experience: [...experience, job(uuid(9), 'AI Corp', ['Dòng của AI', 'Dòng nữa của AI'])] }));
  assert.deepEqual(other.view(id).reworked, []);
  assert.deepEqual(other.undo(id), ALL_BACK);
  other.edit((c) => void c.experience[2].highlights.push('Dòng tự viết'));
  assert.equal(other.view(id).reworked.length, 1);
});

test('undoing a design leaves no note, also when the CV had no settings of its own', () => {
  for (const designConfig of [undefined, null, {}]) {
    for (const [payload, margin] of [
      [{ designConfig: { fontSize: 9.5 } }], [{ templateId: 'compact-dense' }], [{ templateId: 'compact-dense', designConfig: { fontSize: 9 } }],
      [{ designConfig: { fontSize: 9.5 } }, 20], // Chosen by the person afterwards.
    ] as const) {
      const story = new Story({ ...cv, designConfig } as unknown as CvDetail);
      const id = story.apply(story.propose(payload, 'update_design'));
      if (margin) story.cv = { ...story.cv, designConfig: { ...story.cv.designConfig!, marginMm: margin } };
      assert.deepEqual(story.undo(id), ALL_BACK);
      assert.deepEqual([story.view(id).originals, story.view(id).reworked], [[], []]);
    }
  }
});

test('the end date a current job keeps: applied and undone it is as it was, and the card says what will be stored', () => {
  const start = structuredClone(cv);
  start.content.experience[0].endDate = '2024-05';
  start.content.volunteer = [{ id: E2, organization: 'O', position: 'P', startDate: '2020', endDate: '2023', isCurrentRole: true, highlights: ['Dạy học'], hidden: false }];
  const rowsOf = (story: Story, id: string) => story.view(id).changes.flatMap((g) => g.rows.map(({ field, kind, before, after }) => [field, kind, before, after]));
  const notCurrent = ['isCurrentRole', 'changed', true, false];
  for (const [change, stored, rows] of [
    // Unticked without a date: the CV will print the one it kept.
    [{ isCurrentRole: false }, '2024-05', [['endDate', 'added', undefined, '2024-05'], notCurrent]],
    [{ isCurrentRole: false, endDate: '2024-09' }, '2024-09', [['endDate', 'added', undefined, '2024-09'], notCurrent]],
    // Still current: the CV prints no date, before and after.
    [{ position: 'Trưởng nhóm' }, '2024-05', [['position', 'changed', 'Kỹ sư', 'Trưởng nhóm']]],
    [{ endDate: '2024-09' }, '2024-09', [['endDate', 'changed', '2024-05', '2024-09']]],
  ] as const) {
    for (const forgets of [false, true]) {
      const story = new Story(start);
      const { experience, volunteer } = contentForAi(start.content);
      const id = story.propose({ experience: [{ ...experience[0], ...change }, experience[1]], volunteer });
      if (forgets) story.messages[0].proposals![0].before = {}; // Then whole sections are replaced.
      assert.deepEqual(rowsOf(story, id), rows);
      story.apply(id);
      assert.equal(story.cv.content.experience[0].endDate, stored);
      assert.equal(story.cv.content.volunteer?.[0].endDate, '2023');
      assert.deepEqual(rowsOf(story, id), rows);
      assert.deepEqual(story.undo(id), ALL_BACK);
      assert.deepEqual(story.cv.content, start.content);
      assert.deepEqual(rowsOf(story, id), rows);
    }
  }
});

test('ticked by the AI, the end date is taken off, and undo brings it back', () => {
  const start = structuredClone(cv);
  Object.assign(start.content.experience[0], { endDate: '2024-05', isCurrentRole: false });
  const story = new Story(start);
  const [first, second] = start.content.experience;
  const id = story.apply(story.propose({ experience: [{ ...first, endDate: null, isCurrentRole: true }, second] }));
  assert.equal(story.cv.content.experience[0].endDate, null);
  story.undo(id);
  assert.deepEqual(story.cv.content, start.content);
});

/** Repeatable random numbers. */
function randomFrom(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % below;
  };
}

type Entry = { isCurrentRole?: boolean; endDate?: string | null; id?: string; name?: string; company?: string; highlights?: string[]; keywords?: string[] };
const SECTIONS = ['experience', 'projects', 'skills', 'interests'] as const; // Skills have no ids.
const uuid = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const textsIn = (value: unknown): unknown[] =>
  typeof value === 'object' && value !== null ? Object.values(value).flatMap(textsIn) : [value];

/** One random story. `types`: the person writes, moves and deletes in between. */
function tell(seed: number, types: boolean) {
  const WORDS = ['alpha', 'bravo', 'delta', 'kilo', 'mike', 'oscar', 'tango', 'victor', 'whisky', 'zulu'];
  const next = randomFrom(seed);
  const story = new Story();
  let count = 0;
  const words = () => `${WORDS[next(10)]} ${WORDS[next(10)]} ${WORDS[next(10)]} ${WORDS[next(10)]}`;
  const lines = (sign: string) => Array.from({ length: next(4) }, () => `${sign} ${words()} ${(count += 1)}`);
  const entry = (section: (typeof SECTIONS)[number], sign: string): Entry => {
    const name = `${sign} ${words()} ${(count += 1)}`;
    if (section === 'experience') {
      // Three kinds: current, current with the end date it had before, and past.
      const kind = count % 3;
      return { ...job(uuid(count), name, lines(sign)), endDate: kind ? '2024-05' : null, isCurrentRole: kind < 2 } as Entry;
    }
    if (section === 'projects') return { id: uuid(count), name, description: '', technologies: [], highlights: lines(sign), hidden: false } as Entry;
    return { ...(section === 'interests' ? { id: uuid(count) } : { category: '' }), name, keywords: lines(sign), hidden: false } as unknown as Entry;
  };
  const entriesOf = (content: CvDetail['content'], section: string) => (content as unknown as Record<string, Entry[]>)[section];
  const listOf = (e: Entry) => (e.highlights ?? e.keywords)!;
  const nameOf = (e: Entry) => (e.company ?? e.name)!;
  story.edit((content) => {
    for (const section of SECTIONS) (content as Record<string, unknown>)[section] = Array.from({ length: 1 + next(2) }, () => entry(section, 'gốc'));
  });
  const start = structuredClone(story.cv);

  const log: string[] = [];
  const note = (what: string) => log.push(`${what}: ${JSON.stringify([story.text, ...SECTIONS.map((s) => entriesOf(story.cv.content, s).map((e) => [nameOf(e), ...listOf(e)]))])}`);
  const gone = new Set<unknown>(); // Originals the person changed or deleted where they stood.
  const own = new Set<unknown>(); // Whole texts of the person.
  const madeBy = new Map<unknown, string>(); // Whole texts of the AI.
  const kept = new Set<string>(); // Entries of the AI that the person changed.
  note('start');

  const type = () => {
    const section = SECTIONS[next(4)];
    const action = next(8);
    story.edit((content) => {
      const entries = entriesOf(content, section);
      const text = `người ${words()} ${(count += 1)}`;
      const at = next(Math.max(1, entries.length));
      const e = entries[at];
      if (action === 0) {
        gone.add(content.personalInfo.summary);
        content.personalInfo.summary = next(2) ? text : `${content.personalInfo.summary}.`;
        own.add(content.personalInfo.summary);
      } else if (action === 1 || !e) {
        const added = entry(section, 'người');
        entries.splice(next(entries.length + 1), 0, added);
        textsIn([nameOf(added), ...listOf(added)]).forEach((t) => own.add(t));
      } else if (action === 2) entries.splice(next(entries.length), 0, ...entries.splice(at, 1));
      else if (action === 3) textsIn(entries.splice(at, 1)).forEach((t) => gone.add(t));
      else {
        const list = listOf(e);
        const i = next(Math.max(1, list.length));
        kept.add(nameOf(e));
        if (action === 4 || list.length === 0) list.splice(next(list.length + 1), 0, text);
        else if (action === 5) list.splice(next(list.length), 0, ...list.splice(i, 1));
        else if (action === 6) gone.add(list.splice(i, 1)[0]);
        else {
          gone.add(list[i]);
          list[i] = next(2) ? text : `${list[i]}.`;
          own.add(list[i]);
        }
        if (action === 4 || list.length === 0) own.add(text);
      }
    });
    note(`type ${action}`);
  };

  const propose = (): string | null => {
    const fresh: unknown[] = [];
    const ai = (from?: string) => {
      const text = from && next(3) === 0 ? `${from} (AI ${(count += 1)})` : `AI ${words()} ${(count += 1)}`;
      fresh.push(text);
      return text;
    };
    const payload: Record<string, unknown> = {};
    if (next(2)) payload.personalInfo = { summary: ai() };
    for (const section of SECTIONS) {
      if (next(2)) continue;
      const entries = structuredClone(entriesOf(contentForAi(story.cv.content), section)).flatMap((e) => {
        if (next(8) === 0) return [];
        const list = listOf(e).flatMap((line) => (next(3) === 0 ? [ai(line)] : next(6) === 0 ? [] : [line]));
        if (next(4) === 0) list.push(ai());
        if (next(6) === 0) list.reverse();
        if (section === 'experience' && next(4) === 0) {
          e.isCurrentRole = !e.isCurrentRole;
          e.endDate = e.isCurrentRole || next(2) ? null : `2025-0${1 + next(9)}`;
        }
        return [{ ...e, [e.highlights ? 'highlights' : 'keywords']: list }];
      });
      if (next(5) === 0) {
        const added = entry(section, 'AI');
        fresh.push(nameOf(added), ...listOf(added));
        entries.push(added);
      }
      if (next(6) === 0) entries.reverse();
      payload[section] = entries;
    }
    if (Object.keys(payload).length === 0) return null;
    const id = story.propose(payload);
    if (story.state(id) !== 'pending') return null;
    story.apply(id);
    fresh.forEach((text) => madeBy.set(text, id));
    note(`apply ${id}`);
    return id;
  };

  const why = () => `seed ${seed}\n${log.join('\n')}`;
  const undo = (id: string) => {
    const typed = textsIn(story.cv.content).filter((text) => own.has(text));
    story.undo(id);
    note(`undo ${id}`);
    const now = new Set(textsIn(story.cv.content));
    for (const text of typed) assert.ok(now.has(text), `"${text}" was typed and is gone, ${why()}`);
    assert.equal(story.view(id).canUndo, false, `can be undone twice, ${why()}`);
  };

  const ids: string[] = [];
  for (let n = 1 + next(4); n > 0; n--) {
    const id = propose();
    if (id) ids.push(id);
    if (types) for (let k = next(3); k > 0; k--) type();
  }
  const orders = [ids.toReversed(), ids, ids.map((id) => [next(1000), id] as const).sort((a, b) => a[0] - b[0]).map(([, id]) => id)];
  const order = orders[seed % 3];
  // What a card says of the proposals on top of it holds: without them it can be undone.
  for (const id of ids.filter((i) => story.view(i).isCovered)) {
    const copy = new Story(story.cv);
    copy.messages = story.messages;
    for (const later of ids.slice(ids.indexOf(id) + 1).reverse()) if (copy.view(later).canUndo) copy.undo(later);
    assert.equal(copy.view(id).canUndo, true, `${id} is not covered, ${why()}`);
  }
  let again = next(3);
  while (order.some((id) => story.view(id).canUndo)) {
    for (const id of order) {
      if (!story.view(id).canUndo) continue;
      undo(id);
      if (types && next(3) === 0) type();
      if (again > 0 && next(2) && story.state(id) === 'pending') {
        again--;
        story.apply(id);
        note(`apply again ${id}`);
      }
    }
  }
  return { story, start, ids, gone, own, madeBy, kept, why, entriesOf, listOf, nameOf };
}

test('up to four proposals, undone in any order and applied again: the CV is what it was', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { story, start, ids, why } = tell(seed, false);
    assert.deepEqual(story.cv.content, start.content, why());
    for (const id of ids) assert.equal(story.view(id).originals.length + story.view(id).reworked.length, 0, why());
  }
});

test('with typing, moves and deletes in between: nothing typed goes, nothing of the AI stays unsaid, no original is lost', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { story, start, ids, gone, own, madeBy, kept, why, entriesOf, listOf, nameOf } = tell(seed, true);
    const onCards = new Set(ids.flatMap((id) => originals(story, id)).flat());
    const said = (id: string) => story.view(id).originals.length + story.view(id).reworked.length > 0;
    const has = (texts: unknown[], text: unknown) => assert.ok(texts.includes(text) || gone.has(text) || onCards.has(text), `"${text}" was there first and is gone, ${why()}`);

    has([story.text], start.content.personalInfo.summary);
    for (const section of SECTIONS) {
      const entries = entriesOf(story.cv.content, section);
      for (const old of entriesOf(start.content, section)) {
        const now = entries.find((e) => nameOf(e) === nameOf(old));
        if (!now && gone.has(nameOf(old))) continue; // The person deleted the whole of it.
        [nameOf(old), ...listOf(old)].forEach((text) => has(now ? [nameOf(now), ...listOf(now)] : [], text));
      }
      for (const e of entries) {
        const isReworked = madeBy.has(nameOf(e)) && kept.has(nameOf(e));
        if (isReworked) assert.ok(said(madeBy.get(nameOf(e))!), `"${nameOf(e)}" stayed unsaid, ${why()}`);
        for (const text of isReworked ? [] : [nameOf(e), ...listOf(e)]) assert.ok(!madeBy.has(text), `"${text}" of the AI is left, ${why()}`);
      }
    }
    assert.ok(!madeBy.has(story.text), why());
    // A text of the AI's that the person added a full stop to.
    for (const text of textsIn(story.cv.content)) {
      const id = own.has(text) ? madeBy.get(String(text).replace(/\.+$/, '')) : undefined;
      if (id) assert.ok(said(id), `"${text}" stayed unsaid, ${why()}`);
    }
  }
});
