import assert from 'node:assert/strict';
import test from 'node:test';
import { CvContentSchema } from '../../../contracts/cv.contract.ts';
import { completeCvContent, completeDesign, completeLetterContent } from '../complete-content.ts';

const person = { fullName: 'An', title: 'Kế toán', email: 'an@gmail' };
const whole = { personalInfo: person, experience: [], education: [], skills: [], projects: [] };

test('what was typed stays as it is, also when the contract would refuse it', () => {
  for (const email of ['an@', 'an@gmail', 'an@example.com ', 'a@b.co / c@d.co', 'ân@example.com']) {
    const content = { ...whole, personalInfo: { ...person, email } };
    assert.equal(completeCvContent(content).personalInfo.email, email);
  }
  const odd = {
    ...whole,
    languages: [{ id: 'l1', language: 'Anh', fluency: 'IELTS 7.5' }],
    skills: [{ id: 's1', name: 'Excel', level: 9, keywords: ['Pivot'] }],
    unknownPart: { kept: true },
  };
  const out = completeCvContent(odd) as unknown as typeof odd;
  assert.deepEqual([out.languages, out.skills, out.unknownPart], [odd.languages, odd.skills, odd.unknownPart]);
});

test('a CV that is whole is not changed', () => {
  const id = (n: number) => `10000000-0000-4000-8000-00000000000${n}`;
  const job = { company: 'A', position: 'B', startDate: '2020', endDate: null, highlights: ['x'] };
  const content = { ...whole, experience: [{ id: id(1), ...job }, { id: id(2), ...job }], languages: undefined };
  const { languages, ...rest } = completeCvContent(content);
  assert.equal(languages, undefined);
  assert.deepEqual(rest.experience, content.experience);
  assert.deepEqual(completeCvContent(rest), rest, 'and completing it again says the same');
});

test('missing parts are filled in, never with somebody else’s', () => {
  for (const nothing of [undefined, null, {}, 'text', []]) {
    const out = completeCvContent(nothing);
    assert.deepEqual([out.personalInfo.fullName, out.personalInfo.email], ['', '']);
    assert.deepEqual([out.experience, out.education, out.skills, out.projects, out.profiles], [[], [], [], [], []]);
    assert.equal(CvContentSchema.safeParse(out).success, true);
  }
  const onlyPerson = completeCvContent({ personalInfo: { fullName: 'An', phone: 84901, location: null } });
  assert.deepEqual(onlyPerson.personalInfo, { fullName: 'An', title: '', email: '', phone: '84901' });
});

test('an entry gets what the editor needs, and an id nobody else has', () => {
  const taken = completeCvContent({ experience: [{}, {}] }).experience.map(({ id }) => id);
  const content = {
    experience: [{ company: 'x' }, { id: taken[0], company: 'y' }, { id: taken[0], company: 'z' }, null],
    projects: [{ name: 'P', sourceUrl: 'github.com/an/p', technologies: 'Go, SQL', highlights: [null, 'a', 5] }, { name: 'Q', sourceUrl: null }],
    skills: ['Excel', { name: 'Word', keywords: null }],
    profiles: [{ url: 'x.co' }],
    education: { institution: 'NEU' },
  };
  const out = completeCvContent(content);
  assert.deepEqual(out.experience.map(({ company }) => company), ['x', 'y', 'z']);
  assert.equal(out.experience[1].id, taken[0], 'a stored id stays with the first that has it');
  assert.equal(new Set(out.experience.map(({ id }) => id)).size, 3);
  assert.deepEqual(out.projects.map(({ sourceUrl }: { sourceUrl?: string }) => sourceUrl), ['github.com/an/p', undefined]);
  assert.deepEqual([out.projects[0].technologies, out.projects[0].highlights], [['Go, SQL'], ['a', '5']]);
  assert.deepEqual(out.skills.map(({ name, keywords }) => [name, keywords]), [['Excel', []], ['Word', []]]);
  assert.equal(out.profiles[0].network, '');
  assert.equal(out.education[0].institution, 'NEU');
  assert.equal(CvContentSchema.safeParse(out).success, true);
  // The same each time, or opening the same CV twice would look like a change.
  assert.deepEqual(completeCvContent(content), out);
  assert.deepEqual(completeCvContent(out), out);
});

test('a letter gets every field, and keeps its text', () => {
  const empty = completeLetterContent(null);
  assert.deepEqual([empty.sender.fullName, empty.recipient.company, empty.greeting, empty.paragraphs], ['', '', '', []]);
  const out = completeLetterContent({ sender: null, recipient: { name: 'Chị Lan' }, date: 2026, paragraphs: ['a', null, 'b'] });
  assert.deepEqual([out.sender.email, out.recipient.name, out.recipient.title, out.date], ['', 'Chị Lan', '', '2026']);
  assert.deepEqual(out.paragraphs, ['a', 'b']);
  assert.deepEqual(completeLetterContent({ paragraphs: 'Một đoạn' }).paragraphs, ['Một đoạn']);
  assert.deepEqual(completeLetterContent({ paragraphs: ['', 'x'] }).paragraphs, ['', 'x'], 'an empty paragraph is one being written');
});

test('a design keeps odd values and loses only those of another kind', () => {
  const odd = { fontSize: 7.5, marginMm: 45, paperSize: 'a5', sectionOrder: ['skills', 'hobbies'], showAvatar: false };
  assert.deepEqual(completeDesign(odd), odd);
  assert.deepEqual(completeDesign({ fontSize: '11', lineHeight: 'big', marginMm: null, fontFamily: 'Arial', sectionOrder: 'x', sectionTitles: [] }), { fontSize: 11 });
  assert.deepEqual([null, undefined, 'a4', []].map(completeDesign), [undefined, undefined, undefined, undefined]);
  assert.deepEqual(completeDesign({}), {});
});

test('skill groups may go without an id, but not share one', () => {
  const out = completeCvContent({ skills: [{ name: 'a' }, { id: 's', name: 'b' }, { id: 's', name: 'c' }] }).skills;
  assert.deepEqual([out[0].id, out[1].id], [undefined, 's']);
  assert.ok(out[2].id && out[2].id !== 's');
});
