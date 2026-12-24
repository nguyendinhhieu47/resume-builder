import assert from 'node:assert/strict';
import test from 'node:test';
import type { CvDetail } from '../../../../contracts/cv.contract.ts';
import { registerSourceResolver } from '../../../../lib/workspace/__tests__/browser-env.ts';
import type { ChatProposal } from '../ai-proposal.ts';
import type { ChatMessage } from '../chat-history-store.ts';

registerSourceResolver();
const { applyInChat, undoInChat, viewInChat } = await import('../proposal-history.ts');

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
    const content = this.cv.content as unknown as Record<string, unknown>;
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
    this.cv = result.cv;
    return result;
  }
  view = (id: string) => viewInChat(this.messages, id, 'prop_1', this.cv);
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
const AI = ['Xây 12 dịch vụ', 'Giữ hệ thống chạy', 'Kèm cặp nhân sự', 'Tiết kiệm ngân sách'];

test('lines the person moved after the AI rewrote them all get their own words back', () => {
  for (const order of [[2, 0, 1, 3], [3, 2, 1, 0], [1, 0, 3, 2]]) {
    const story = new Story();
    const id = story.lines(AI);
    story.edit((c) => void (c.experience[0].highlights = order.map((i) => AI[i])));
    const { overwritten, isPartial } = story.undo(id);
    assert.deepEqual(story.highlights, order.map((i) => LINES[i]));
    assert.deepEqual([overwritten, isPartial], [false, false]);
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

test('an AI line that was moved and edited is still found; the person hears that their edit went', () => {
  const story = new Story();
  const id = story.lines(AI);
  story.edit((c) => void (c.experience[0].highlights = [`${AI[2]} mới vào`, AI[0], AI[1], AI[3]]));
  const { overwritten, isPartial } = story.undo(id);
  assert.deepEqual(story.highlights, [LINES[2], LINES[0], LINES[1], LINES[3]]);
  assert.deepEqual([overwritten, isPartial], [true, false]);
});

test('an original without a sure place stays on the card, and the text typed there stays in the CV', () => {
  for (const [typed, left] of [
    [[AI[0], AI[1], AI[3]], [LINES[0], LINES[1], LINES[3]]], // Deleted.
    [[AI[0], AI[1], 'Quản lý kho', AI[3]], [LINES[0], LINES[1], 'Quản lý kho', LINES[3]]], // Written anew.
  ]) {
    const story = new Story();
    const id = story.lines(AI);
    story.edit((c) => void (c.experience[0].highlights = typed));
    assert.deepEqual(originals(story, id), []); // Undo can still bring the others back.
    const { overwritten, isPartial } = story.undo(id);
    assert.deepEqual(story.highlights, left);
    assert.deepEqual([overwritten, isPartial], [false, true]);
    assert.equal(story.view(id).canUndo, false);
    assert.deepEqual(originals(story, id), [LINES[2]]);
    // Typed back by hand: nothing is missing any more.
    story.edit((c) => void c.experience[0].highlights.push(LINES[2]));
    assert.deepEqual(originals(story, id), []);
  }
});

test('text written anew over the AI’s is the person’s: nothing to undo, and the original is on the card', () => {
  const story = new Story();
  const id = story.summary('Kỹ sư có năm năm kinh nghiệm');
  story.edit((c) => void (c.personalInfo.summary = 'Hoàn toàn khác'));
  assert.equal(story.state(id), 'pending');
  assert.deepEqual(originals(story, id), ['Tóm tắt gốc']);
});

test('a skipped proposal is taken back without touching the CV', () => {
  const story = new Story();
  const id = story.lines(AI);
  story.edit((c) => void c.experience[0].highlights.splice(2, 1));
  story.undo(id);
  const { cv: now } = story;
  story.messages[0].proposals![0].status = 'rejected';
  assert.equal(undoInChat(story.messages, id, 'prop_1', now)?.cv, now);
});

test('two proposals for one field, undone in either order, end at the original', () => {
  for (const order of [[0, 1], [1, 0]]) {
    const story = new Story();
    const ids = [story.summary('Bản một của AI'), story.summary('Ngắn hơn hẳn')];
    assert.deepEqual(ids.map(story.state), ['applied+undo', 'applied+undo']);
    const { overwritten, isPartial } = story.undo(ids[order[0]]);
    assert.deepEqual([overwritten, isPartial], [false, false]); // Nobody typed anything.
    assert.equal(story.text, order[0] === 0 ? 'Tóm tắt gốc' : 'Bản một của AI');
    if (order[0] === 0) {
      assert.deepEqual(ids.map(story.state), ['pending', 'pending']);
      // Also after more typing the second card does not offer the AI's first text.
      story.edit((c) => void (c.personalInfo.summary = 'Tóm tắt gốc, sửa thêm'));
      assert.equal(story.view(ids[1]).canUndo, false);
    } else {
      story.undo(ids[0]);
      assert.equal(story.text, 'Tóm tắt gốc');
    }
  }
});

test('three proposals in a row, undone in any order, end at the original', () => {
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const story = new Story();
    const versions = ['Bản một của AI', 'Ngắn hơn hẳn', 'Viết lại lần cuối'];
    const ids = versions.map(story.summary);
    for (const i of order) {
      if (story.view(ids[i]).canUndo) story.undo(ids[i]);
    }
    assert.equal(story.text, 'Tóm tắt gốc', `order ${order}`);
    assert.ok(ids.every((id) => story.state(id) === 'pending'));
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
  assert.equal(story.undo(second).overwritten, false);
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
      for (const i of order) if (story.view(ids[i]).canUndo) story.undo(ids[i]);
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

test('whatever is typed and moved in between: typed text stays, and no original goes without a word', () => {
  const WORDS = ['alpha', 'bravo', 'delta', 'kilo', 'mike', 'oscar', 'tango', 'victor', 'whisky', 'zulu'];
  for (let seed = 1; seed <= 500; seed++) {
    const next = randomFrom(seed);
    const words = (n: number) => Array.from({ length: n }, () => WORDS[next(WORDS.length)]).join(' ');
    const story = new Story();
    const start = { lines: [...story.highlights], keywords: story.cv.content.skills.map((s) => s.keywords[0]) };
    const touched = new Set<string>(); // Originals the person changed or deleted.
    const aiLines = new Set<string>();
    const added = new Set<string>(); // Lines of the person's own.
    const appended = new Set<string>(); // Words typed into a line that was there.
    let count = 0;
    const log: string[] = [];

    const type = () => {
      const action = next(6);
      story.edit(({ experience: [first], skills }) => {
        const list = first.highlights;
        const at = next(Math.max(1, list.length));
        const own = `người${(count += 1)}x ${count * 7919}`;
        if (list[at] !== undefined && (action === 2 || action === 3 || action === 4)) touched.add(list[at]);
        if (action === 0 || list.length === 0) {
          list.splice(next(list.length + 1), 0, own);
          added.add(own);
        } else if (action === 1) list.splice(next(list.length), 0, ...list.splice(at, 1));
        else if (action === 2) {
          list[at] += ` #${count}#`;
          appended.add(`#${count}#`);
        } else if (action === 3) {
          list[at] = own;
          added.add(own);
        } else if (action === 4) list.splice(at, 1);
        else skills.splice(next(skills.length), 0, ...skills.splice(next(skills.length), 1));
      });
      log.push(`type ${action}: ${JSON.stringify(story.highlights)}`);
    };
    const propose = () => {
      const lines = story.highlights.flatMap((line) => {
        const pick = next(8);
        const rewritten = pick < 3 ? `AI ${words(4)} ${(count += 1)}` : pick === 3 ? `${line} (AI ${(count += 1)})` : line;
        if (rewritten !== line) aiLines.add(rewritten);
        return pick === 4 ? [] : [rewritten];
      });
      if (next(4) === 0) {
        lines.push(`AI ${words(3)} ${(count += 1)}`);
        aiLines.add(lines.at(-1)!);
      }
      if (next(4) === 0) lines.reverse();
      const [first, ...rest] = story.cv.content.experience;
      const skills = story.cv.content.skills.map((s) => (next(3) ? s : { ...s, keywords: [`AI ${words(2)} ${(count += 1)}`] }));
      const id = story.propose({ experience: [{ ...first, highlights: lines }, ...rest], skills });
      if (story.state(id) === 'pending') story.apply(id);
      log.push(`propose: ${JSON.stringify(story.highlights)}`);
      return id;
    };
    const all = () => JSON.stringify(story.cv.content);

    const ids = [propose()];
    if (next(2)) {
      for (let n = next(3); n > 0; n--) type();
      ids.push(propose());
    }
    for (let n = 1 + next(5); n > 0; n--) type();
    const order = next(2) ? [...ids.keys()] : [...ids.keys()].reverse();
    // What a later proposal covers entirely can only be undone after that one.
    for (const i of [...order, ...order]) {
      const whole = [...added].filter((line) => story.highlights.includes(line));
      const typed = [...appended].filter((word) => all().includes(word));
      if (story.view(ids[i]).canUndo) {
        const { overwritten } = story.undo(ids[i]);
        log.push(`undo ${i}: ${JSON.stringify(story.highlights)}`);
        const why = `seed ${seed}\n${log.join('\n')}`;
        for (const line of whole) assert.ok(story.highlights.includes(line), `"${line}" was typed and is gone, ${why}`);
        if (typed.some((word) => !all().includes(word))) assert.ok(overwritten, `an edit went without a word, ${why}`);
        assert.equal(story.view(ids[i]).canUndo, false, `can be undone twice, ${why}`);
      }
      if (next(3) === 0) type();
    }
    const why = `seed ${seed}\n${log.join('\n')}`;
    const onCards = new Set(ids.flatMap((id) => originals(story, id)).flat());
    for (const line of start.lines) {
      if (touched.has(line)) continue;
      assert.ok(story.highlights.includes(line) || onCards.has(line), `"${line}" was there first and is gone, ${why}`);
    }
    for (const word of start.keywords) assert.ok(all().includes(`"${word}"`) || onCards.has(word), `"${word}" is gone, ${why}`);
    for (const line of story.highlights) assert.ok(!aiLines.has(line), `"${line}" of the AI is left, ${why}`);
  }
});
