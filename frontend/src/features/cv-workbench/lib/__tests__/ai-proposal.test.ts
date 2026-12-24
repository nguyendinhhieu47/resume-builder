import assert from 'node:assert/strict';
import test from 'node:test';
import type { CvDetail } from '../../../../contracts/cv.contract.ts';
import type { AiProposedChange } from '../../../../contracts/ai.contract.ts';
import { registerSourceResolver } from '../../../../lib/workspace/__tests__/browser-env.ts';
import type { ChatProposal } from '../ai-proposal.ts';

registerSourceResolver();
const { firstChanges } = await import('../cv-changes.ts');
const { cvAfterProposal, proposalView, undoProposal, undoRecord } = await import('../ai-proposal.ts');

const E1 = '11111111-1111-4111-8111-111111111111';
const E2 = '22222222-2222-4222-8222-222222222222';
const E3 = '33333333-3333-4333-8333-333333333333';
const job = (id: string, company: string, highlights: string[]) => ({
  id, company, position: 'Kỹ sư', location: '', startDate: '2022-01', endDate: null, isCurrentRole: true, highlights, hidden: false,
});
const cv = {
  id: 'cv', title: 'CV', slug: 'cv', templateId: 'harvard-ats-clean', status: 'draft', atsScore: 1, createdAt: '', updatedAt: '',
  designConfig: { paperSize: 'a4', fontSize: 10.5, lineHeight: 0.62, marginMm: 16 },
  content: {
    personalInfo: { fullName: 'An', title: 'Kỹ sư', email: 'chưa xong@', summary: 'Tóm tắt cũ' },
    profiles: [], education: [], projects: [], certifications: [], awards: [], interests: [], volunteer: [], references: [],
    experience: [job(E1, 'Acme', ['Viết API', 'Trực hệ thống']), job(E2, 'Beta', ['Sửa lỗi'])],
    skills: [{ name: 'Backend', category: 'Backend', keywords: ['Go', 'Rust'], hidden: false }],
  },
} as unknown as CvDetail;

const patch = (payload: Record<string, unknown>, kind: AiProposedChange['kind'] = 'patch_content'): ChatProposal => ({
  id: 'prop_1', kind, toolName: 't', summary: 's', status: 'pending', payload,
});
const apply = (from: CvDetail, proposal: ChatProposal) => {
  const next = cvAfterProposal(from, proposal);
  assert.ok(next);
  return { next, applied: { ...proposal, status: 'applied' as const, undo: undoRecord(from, next) } };
};
const edit = (from: CvDetail, change: (content: CvDetail['content']) => void): CvDetail => {
  const copy = structuredClone(from);
  change(copy.content);
  return copy;
};
const same = (a: CvDetail, b: CvDetail) => {
  const bare = ({ content, designConfig, templateId }: CvDetail) => JSON.parse(JSON.stringify({ content, designConfig, templateId }));
  assert.deepEqual(bare(a), bare(b));
};
const rewrite = patch({
  experience: [job(E1, 'Acme', ['Viết 12 API cho 3 đội', 'Trực hệ thống']), job(E2, 'Beta', ['Sửa lỗi'])],
});

test('undo right after applying brings back exactly what was there', () => {
  const proposals = [
    rewrite,
    patch({ personalInfo: { summary: 'Mới', objective: 'Thêm' } }),
    patch({ experience: [job(E2, 'Beta', ['Sửa lỗi']), job(E3, 'Mới', ['x'])], skills: [] }),
    patch({ templateId: 'compact-dense', designConfig: { fontSize: 9.5, marginMm: 12 } }, 'update_design'),
  ];
  for (const proposal of proposals) {
    const { next, applied } = apply(cv, proposal);
    const undone = undoProposal(next, applied.undo);
    same(undone.cv, cv);
    assert.equal(undone.overwritten, false);
  }
  const plain = { ...cv, designConfig: undefined };
  const { next, applied } = apply(plain, proposals[3]);
  // Not undefined, which a save leaves out: the AI's design would be back after a reload.
  same(undoProposal(next, applied.undo).cv, { ...plain, designConfig: {} as never });
  assert.equal(proposalView(applied, plain).state, 'pending');
});

test('the undo record survives being stored', () => {
  const { next, applied } = apply(cv, rewrite);
  same(undoProposal(next, JSON.parse(JSON.stringify(applied.undo))).cv, cv);
});

test('undo keeps what the person typed elsewhere in between', () => {
  const { next, applied } = apply(cv, rewrite);
  const typed = edit(next, (c) => {
    c.personalInfo.fullName = 'Bình';
    c.experience[0].company = 'Acme VN';
    c.experience[0].highlights.push('Viết thêm');
    c.experience[1].highlights[0] = 'Sửa 40 lỗi';
    c.experience.push(job(E3, 'Gamma', ['Mới']) as never);
  });
  const { cv: undone, overwritten } = undoProposal(typed, applied.undo);
  assert.equal(overwritten, false);
  same(undone, edit(cv, (c) => {
    c.personalInfo.fullName = 'Bình';
    c.experience[0].company = 'Acme VN';
    c.experience[0].highlights = ['Viết API', 'Trực hệ thống', 'Viết thêm'];
    c.experience[1].highlights[0] = 'Sửa 40 lỗi';
    c.experience.push(job(E3, 'Gamma', ['Mới']) as never);
  }));
});

test('text typed over the AI’s own words goes back to what was there, and undo says so', () => {
  const { next, applied } = apply(cv, rewrite);
  const typed = edit(next, (c) => {
    c.experience[0].highlights[0] = 'Viết 12 API cho 5 đội';
  });
  const undone = undoProposal(typed, applied.undo);
  same(undone.cv, cv);
  assert.equal(undone.overwritten, true);
});

test('undo brings back entries the AI removed, in their place, and leaves those the person removed', () => {
  const { next, applied } = apply(cv, patch({ experience: [job(E2, 'Beta', ['Sửa 9 lỗi'])] }));
  same(undoProposal(next, applied.undo).cv, cv);
  const typed = edit(next, (c) => {
    c.experience = [];
  });
  assert.deepEqual(undoProposal(typed, applied.undo).cv.content.experience.map((e) => e.id), [E1]);
});

test('undo restores the order the AI changed, or keeps the one the person chose', () => {
  const [a, b] = cv.content.experience;
  const reordered = apply(cv, patch({ experience: [b, a] }));
  const typed = edit(reordered.next, (c) => {
    c.experience[0].company = 'Beta VN';
  });
  assert.deepEqual(undoProposal(typed, reordered.applied.undo).cv.content.experience.map((e) => e.company), ['Acme', 'Beta VN']);

  const kept = apply(cv, rewrite);
  const swapped = edit(kept.next, (c) => {
    c.experience.reverse();
  });
  const undone = undoProposal(swapped, kept.applied.undo).cv.content.experience;
  assert.deepEqual(undone.map((e) => e.company), ['Beta', 'Acme']);
  assert.equal(undone[1].highlights[0], 'Viết API');
});

test('undo takes the AI’s keyword away and keeps the person’s', () => {
  const { next, applied } = apply(cv, patch({ skills: [{ name: 'Backend', category: 'Backend', keywords: ['Go', 'Rust', 'Kafka'] }] }));
  const typed = edit(next, (c) => {
    c.skills[0].keywords.push('gRPC');
  });
  assert.deepEqual(undoProposal(typed, applied.undo).cv.content.skills[0].keywords, ['Go', 'Rust', 'gRPC']);
});

test('design undo keeps a setting chosen in between', () => {
  const plain = { ...cv, designConfig: undefined };
  const { next, applied } = apply(plain, patch({ designConfig: { marginMm: 12 } }, 'update_design'));
  const typed = { ...next, designConfig: { ...next.designConfig!, primaryColor: 'teal' } };
  const { designConfig } = undoProposal(typed, applied.undo).cv;
  assert.equal(designConfig?.marginMm, 16);
  assert.equal(designConfig?.primaryColor, 'teal');
});

test('the preview shows every change against the CV as it is now', () => {
  const now = edit(cv, (c) => {
    c.experience[1].highlights.push('Vừa gõ thêm');
  });
  const view = proposalView(rewrite, now);
  assert.equal(view.state, 'pending');
  assert.deepEqual(view.changes, [
    { section: 'experience', entry: 'Kỹ sư – Acme', kind: 'changed', rows: [
      { field: 'highlights', kind: 'changed', before: 'Viết API', after: 'Viết 12 API cho 3 đội' },
    ] },
    // Without the text it was made from, a proposal replaces the section: the person sees that.
    { section: 'experience', entry: 'Kỹ sư – Beta', kind: 'changed', rows: [
      { field: 'highlights', kind: 'removed', before: 'Vừa gõ thêm' },
    ] },
  ]);
});

test('a proposal made before the person went on typing keeps what they typed', () => {
  const now = edit(cv, (c) => {
    c.experience[1].highlights.push('Vừa gõ thêm');
    c.personalInfo.title = 'Trưởng nhóm';
  });
  const asked: ChatProposal = { ...rewrite, before: { experience: cv.content.experience } };
  assert.deepEqual(proposalView(asked, now).changes.map((c) => c.entry), ['Kỹ sư – Acme']);
  const next = cvAfterProposal(now, asked);
  assert.deepEqual(next?.content.experience[1].highlights, ['Sửa lỗi', 'Vừa gõ thêm']);
  const summary: ChatProposal = { ...patch({ personalInfo: { summary: 'Mới' } }), before: { personalInfo: cv.content.personalInfo } };
  assert.equal(cvAfterProposal(now, summary)?.content.personalInfo.title, 'Trưởng nhóm');
  assert.equal(cvAfterProposal(now, summary)?.content.personalInfo.summary, 'Mới');
});

test('a proposal that does not say what the section was replaces it, and shows that', () => {
  for (const before of [{}, { experience: null }, { summary: 'x' }]) {
    const view = proposalView({ ...rewrite, before }, cv);
    assert.equal(view.state, 'pending');
    assert.equal(view.changes[0].rows[0].after, 'Viết 12 API cho 3 đội');
  }
  assert.equal(proposalView({ ...patch({ personalInfo: { summary: 'Mới' } }), before: {} }, cv).state, 'pending');
});

test('one section the CV did not have leaves the others as they were typed since', () => {
  // The server sends null for it.
  const now = edit(cv, (c) => {
    c.experience[1].highlights.push('Vừa gõ thêm');
  });
  const languages = [{ id: E3, language: 'Anh', fluency: 'fluent' }];
  const next = cvAfterProposal(now, {
    ...patch({ ...rewrite.payload, languages }), before: { experience: cv.content.experience, languages: null },
  });
  assert.deepEqual(next?.content.experience[1].highlights, ['Sửa lỗi', 'Vừa gõ thêm']);
  assert.equal(next?.content.experience[0].highlights[0], 'Viết 12 API cho 3 đội');
  assert.equal(next?.content.languages?.[0].language, 'Anh');
});

test('moved lines are shown as a new order', () => {
  const now = edit(cv, (c) => void (c.experience[0].highlights = ['Một', 'Hai', 'Ba']));
  const { state, changes } = proposalView(patch({ experience: [job(E1, 'Acme', ['Ba', 'Một', 'Hai']), now.content.experience[1]] }), now);
  assert.equal(state, 'pending');
  assert.deepEqual(changes[0].rows, [
    { field: 'highlights', kind: 'moved', before: ['Một', 'Hai', 'Ba'], after: ['Ba', 'Một', 'Hai'] },
  ]);
});

test('an entry hidden since the question stays hidden', () => {
  // Older CVs have no flag; the schema fills it in on both sides alike.
  const asked = cv.content.experience.map((entry) => ({ ...entry, hidden: undefined }));
  const now = edit(cv, (c) => {
    c.experience[1].hidden = true;
  });
  assert.equal(cvAfterProposal(now, { ...rewrite, before: { experience: asked } })?.content.experience[1].hidden, true);
});

test('the second of two proposals does not bring the skipped first one along', () => {
  const first = rewrite.payload.experience as typeof cv.content.experience;
  const second: ChatProposal = {
    ...patch({ experience: [first[0], { ...first[1], company: 'Beta JSC' }] }),
    before: { experience: first },
  };
  const next = cvAfterProposal(cv, second);
  assert.equal(next?.content.experience[1].company, 'Beta JSC');
  assert.equal(next?.content.experience[0].highlights[0], 'Viết API');
});

test('the preview shows added, removed and moved entries, hidden flags and long text in full', () => {
  const long = 'x'.repeat(2000);
  const [a, b] = cv.content.experience;
  const { changes } = proposalView(patch({
    personalInfo: { summary: long },
    experience: [{ ...b, hidden: true }, a, job(E3, 'Gamma', ['Mới'])],
    skills: [],
  }), cv);
  const find = (section: string, kind: string) => changes.filter((c) => c.section === section && c.kind === kind);
  assert.equal(find('personalInfo', 'changed')[0].rows[0].after, long);
  assert.deepEqual(find('experience', 'moved')[0].rows[0], {
    field: 'order', kind: 'moved', before: ['Kỹ sư – Acme', 'Kỹ sư – Beta'], after: ['Kỹ sư – Beta', 'Kỹ sư – Acme'],
  });
  assert.deepEqual(find('experience', 'changed')[0].rows, [{ field: 'hidden', kind: 'changed', before: false, after: true }]);
  assert.equal(find('experience', 'added')[0].entry, 'Kỹ sư – Gamma');
  assert.equal(find('skills', 'removed')[0].entry, 'Backend');
});

test('a design change is compared with what the page looks like now, not with empty settings', () => {
  const plain = { ...cv, designConfig: undefined };
  const { changes } = proposalView(patch({ designConfig: { fontSize: 9.5 } }, 'update_design'), plain);
  assert.deepEqual(changes[0].rows, [{ field: 'fontSize', kind: 'changed', before: 10.5, after: 9.5 }]);
  // This template has narrower margins of its own, which the first setting replaces.
  const compact = { ...plain, templateId: 'compact-dense' };
  assert.deepEqual(proposalView(patch({ designConfig: { fontSize: 9 } }, 'update_design'), compact).changes[0].rows, [
    { field: 'fontSize', kind: 'changed', before: 9.5, after: 9 },
    { field: 'marginMm', kind: 'changed', before: 12, after: 16 },
  ]);
});

test('an applied change of template lists the same changes as before it was applied', () => {
  for (const from of [cv, { ...cv, designConfig: undefined }]) {
    const proposal = patch({ templateId: 'compact-dense' }, 'update_design');
    const { next, applied } = apply(from, proposal);
    assert.deepEqual(proposalView(applied, next).changes, proposalView(proposal, from).changes);
  }
});

test('what is not a valid change is neither shown nor applied', () => {
  for (const payload of [{ experience: null }, { skills: 'Go' }, { experience: [{ id: E1 }] }, { unknown: 1 }, {}]) {
    assert.equal(proposalView(patch(payload as Record<string, unknown>), cv).state, 'invalid');
    assert.equal(cvAfterProposal(cv, patch(payload as Record<string, unknown>)), null);
  }
  const design = patch({ templateId: 'no-such-template', designConfig: { fontSize: 3, marginMm: 12 } }, 'update_design');
  assert.deepEqual(proposalView(design, cv).changes, [
    { section: 'design', kind: 'changed', rows: [{ field: 'marginMm', kind: 'changed', before: 16, after: 12 }] },
  ]);
  assert.equal(cvAfterProposal(cv, design)?.templateId, 'harvard-ats-clean');
});

test('a proposal the CV already matches has nothing to apply', () => {
  assert.equal(proposalView(patch({ personalInfo: { summary: 'Tóm tắt cũ' } }), cv).state, 'nothing');
});

test('an applied change taken back with the editor’s own undo can be applied again', () => {
  const { next, applied } = apply(cv, rewrite);
  assert.equal(proposalView(applied, next).state, 'applied');
  assert.equal(proposalView(applied, next).canUndo, true);
  assert.equal(proposalView(applied, cv).state, 'pending');
  // Applied before undo records existed.
  assert.deepEqual({ ...proposalView({ ...rewrite, status: 'applied' }, next), changes: [] }, { state: 'applied', canUndo: false, changes: [], originals: [] });
});

test('a letter and an application show everything that will be created', () => {
  const letter = proposalView(patch({
    title: 'Thư gửi Shopee',
    content: { sender: { fullName: 'An', email: 'a@b.c' }, recipient: { name: 'HR', company: 'Shopee' }, greeting: 'Chào', paragraphs: ['Một', 'Hai'], signOff: 'Thân' },
  }, 'create_cover_letter'), cv);
  assert.equal(letter.changes[0].entry, 'Thư gửi Shopee');
  assert.deepEqual(letter.changes[0].rows.map((r) => [r.field, r.after]), [
    ['sender', ['An', 'a@b.c']], ['recipient', ['HR', 'Shopee']], ['greeting', 'Chào'], ['paragraphs', 'Một'], ['paragraphs', 'Hai'], ['signOff', 'Thân'],
  ]);
  const application = proposalView(patch({ company: 'Shopee', position: 'Backend', status: 'x', notes: 'n' }, 'create_application'), cv);
  assert.deepEqual(application.changes[0].rows.map((r) => [r.field, r.after]), [
    ['company', 'Shopee'], ['position', 'Backend'], ['status', 'saved'], ['notes', 'n'],
  ]);
  assert.equal(proposalView(patch({ company: ' ' }, 'create_application'), cv).state, 'invalid');
});

test('a long list starts with whole entries and says how many changes there are', () => {
  const group = (rows: number) => ({
    section: 'skills', kind: 'changed' as const, rows: Array.from({ length: rows }, () => ({ field: 'name', kind: 'changed' as const })),
  });
  const cases: Array<[number[], number, number]> = [[[2, 2], 2, 4], [[3, 3, 3], 2, 9], [[9, 1], 1, 10], [[0, 0], 2, 2]];
  for (const [sizes, shown, total] of cases) {
    const result = firstChanges(sizes.map(group), 6);
    assert.deepEqual([result.shown.length, result.total], [shown, total]);
  }
});
