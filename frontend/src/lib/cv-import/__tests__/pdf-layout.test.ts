import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseResumeText } from '../parse-text.ts';
import { reconstructPdfPageLines, type PositionedPdfSpan } from '../pdf-layout.ts';

const WIDTH = 595;
const LETTER = 5.2;
type Item = string | { text: string; right?: string; size?: number; gap?: number; center?: boolean };

/** Sets lines under each other from `top`. A bullet is a span of its own, as printers do it. */
function set(items: readonly Item[], { x = 50, to = 545, top = 790, leading = 15 } = {}): PositionedPdfSpan[] {
  const spans: PositionedPdfSpan[] = [];
  let y = top;
  for (const item of items) {
    const { text, right, size = 10, gap = 0, center = false } = typeof item === 'string' ? { text: item } : item;
    y -= gap;
    const letter = (LETTER * size) / 10;
    const widthOf = (value: string) => value.length * letter;
    const put = (value: string, from: number) => spans.push({ x: from, y, width: widthOf(value), height: size, text: value });
    const isBullet = text.startsWith('• ');
    if (isBullet) put('•', x + 4);
    const body = isBullet ? text.slice(2) : text;
    const from = center ? (WIDTH - widthOf(body)) / 2 : isBullet ? x + 14 : x;
    // Broken where the column ends.
    let line = '';
    for (const word of body.split(' ')) {
      if (line && from + widthOf(`${line} ${word}`) > to) {
        put(line, from);
        y -= leading;
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    put(line, from);
    if (right) put(right, to - widthOf(right));
    y -= leading;
  }
  return spans;
}

const head = (text: string): Item => ({ text, size: 13, gap: 8 });
const NAME: Item[] = [{ text: 'Maya Lindqvist', size: 20 }, 'Marketing Manager'];
const SIDE: Item[] = [
  head('CONTACT'), 'maya@example.com', '+1 415 555 0133', head('SKILLS'), '• Copywriting', '• Figma', '• Excel', head('LANGUAGES'), 'Swedish - Native', head('INTERESTS'), 'Sailing, chess',
];
const LONG = [
  'Grew the company newsletter from four thousand to forty thousand readers within two years of joining the team',
  'Wrote 120 articles about travel, food and local history for the magazine and its weekly digest edition',
];
const SHORT = ['Led a team of five', 'Wrote 120 articles'];
const jobs = (bullets: readonly string[]): Item[] => [
  head('EXPERIENCE'), 'Marketing Manager', 'Northwind Traders', 'Mar 2019 - Present', `• ${bullets[0]}`,
  { text: 'Content Writer', gap: 4 }, 'Blue Finch', 'Jun 2016 - Feb 2019', `• ${bullets[1]}`,
  head('EDUCATION'), 'University of Oregon', 'BA in Journalism', '2012 - 2016',
];
const datesRight = (bullets: readonly string[], hasPlaces: boolean): Item[] => [
  ...NAME, 'maya@example.com | +1 415 555 0133', head('EXPERIENCE'),
  { text: 'Marketing Manager', right: 'Mar 2019 – Present' }, { text: 'Northwind Traders', right: hasPlaces ? 'Portland, OR' : undefined }, `• ${bullets[0]}`,
  { text: 'Content Writer', right: 'Jun 2016 – Feb 2019' }, { text: 'Blue Finch', right: hasPlaces ? 'Seattle, WA' : undefined }, `• ${bullets[1]}`,
  head('EDUCATION'), { text: 'University of Oregon', right: '2012 – 2016' }, 'BA in Journalism',
  head('SKILLS'), 'Copywriting, Figma, Excel',
];
const LEFT = { x: 30, to: 190 };
const RIGHT = { x: 225, to: 560 };
const WIDE_LEFT = { x: 30, to: 365 };
const SIDE_RIGHT = { x: 400, to: 565 };

const PAGES: Record<string, { page: PositionedPdfSpan[]; columns: PositionedPdfSpan[][] }> = {};
const page = (name: string, ...columns: PositionedPdfSpan[][]) => {
  PAGES[name] = { page: columns.flat(), columns };
};
for (const [length, bullets] of [['long', LONG], ['short', SHORT]] as const) {
  page(`one column, ${length} bullets`, set([...NAME, 'maya@example.com | +1 415 555 0133', ...jobs(bullets), head('SKILLS'), 'Copywriting, Figma, Excel']));
  page(`dates at the right, ${length} bullets`, set(datesRight(bullets, false)));
  page(`dates and places at the right, ${length} bullets`, set(datesRight(bullets, true)));
  page(`side column left from the top, ${length} bullets`, set([...NAME, ...SIDE], LEFT), set(jobs(bullets), RIGHT));
  page(`side column left from the top, the name over the jobs, ${length} bullets`, set(SIDE, LEFT), set([...NAME, ...jobs(bullets)], RIGHT));
  page(`side column right from the top, ${length} bullets`, set([...NAME, ...SIDE], SIDE_RIGHT), set(jobs(bullets), WIDE_LEFT));
  page(`side column right from the top, the name over the jobs, ${length} bullets`, set([...NAME, ...jobs(bullets)], WIDE_LEFT), set(SIDE, SIDE_RIGHT));
  const across = set(NAME.map((item) => ({ ...(typeof item === 'string' ? { text: item } : item), center: true })));
  page(`side column left below a name across, ${length} bullets`, across, set(SIDE, { ...LEFT, top: 730 }), set(jobs(bullets), { ...RIGHT, top: 730 }));
  page(`side column right below a name across, ${length} bullets`, across, set(SIDE, { ...SIDE_RIGHT, top: 730 }), set(jobs(bullets), { ...WIDE_LEFT, top: 730 }));
  page(`side column left below a name at the left, ${length} bullets`, set(NAME, LEFT), set(SIDE, { ...LEFT, top: 700 }), set(jobs(bullets), { ...RIGHT, top: 700 }));
  page(`side column left below a tall header, ${length} bullets`, set([...NAME.map((item) => ({ ...(typeof item === 'string' ? { text: item } : item), center: true })), { text: 'Marketing manager with ten years in magazines, shops and a museum, looking for a team that likes to write well and to measure what it does.', gap: 60 }]), set(SIDE, { ...LEFT, top: 620 }), set(jobs(bullets), { ...RIGHT, top: 620 }));
}

for (const [length, bullets] of [['long', LONG], ['short', SHORT]] as const) {
  page(`headings in the middle, dates and places at the right, ${length} bullets`, set(datesRight(bullets, true).map((item) => (typeof item !== 'string' && item.gap ? { ...item, center: true } : item))));
  // Every heading stands at the left of the first line of its section.
  const lines = datesRight(bullets, true).slice(3);
  const isHead = (item: Item) => typeof item !== 'string' && item.size === 13;
  const main = set(lines.filter((item) => !isHead(item)), { x: 185, top: 720 });
  const heads = lines.flatMap((item, index) => (typeof item !== 'string' && isHead(item) ? [{ text: item.text, first: lines[index + 1] }] : []));
  const beside = heads.map(({ text, first }) => {
    const { y } = main.find((span) => span.text === (typeof first === 'string' ? first : first.text))!;
    return { x: 50, y: y + 1, width: text.length * 6, height: 11, text };
  });
  const top = set(datesRight(bullets, true).slice(0, 3));
  PAGES[`headings at the left of their sections, ${length} bullets`] = { page: [...top, ...main, ...beside], columns: [top, main, beside] };
}
page('a name broken by a narrow side column', set([{ text: 'Maya Lindqvist', size: 20 }, 'Marketing Manager', ...SIDE], { x: 30, to: 140 }), set(jobs(LONG), { x: 180, to: 560 }));
page('the name beside the contact', set([...NAME]), [{ x: 400, y: 789, width: 85, height: 8, text: 'maya@example.com' }, { x: 420, y: 778, width: 75, height: 8, text: '+1 415 555 0133' }], set([...jobs(LONG), head('SKILLS'), 'Copywriting, Figma, Excel'], { top: 730 }));

const words = (texts: readonly string[]) => texts.join(' ').split(/\s+/).filter((word) => word && word !== '•');

describe('a page with positions', () => {
  for (const [name, { page: spans, columns }] of Object.entries(PAGES)) {
    describe(name, () => {
      const lines = reconstructPdfPageLines(spans, WIDTH, 842);

      it('every word comes out once', () => {
        assert.deepEqual(words(lines).sort(), words(spans.map(({ text }) => text)).sort());
      });

      it('each column is read from top to bottom', () => {
        const text = words(lines).join(' ');
        for (const column of columns) {
          let from = 0;
          for (const { text: part } of column.filter((span) => span.text !== '•')) {
            const found = text.indexOf(part, from);
            assert.ok(found >= 0, `${part}: not behind what stands above it`);
            from = found + part.length;
          }
        }
      });

      it('the CV has its parts', () => {
        const { content, review } = parseResumeText(lines.join('\n'), { sourceFormat: 'pdf' });
        const { fullName, title, email } = content.personalInfo;
        assert.deepEqual([fullName, title, email], ['Maya Lindqvist', 'Marketing Manager', 'maya@example.com']);
        assert.deepEqual(content.experience.map((job) => [job.position, job.company, job.startDate, job.endDate, job.highlights.length]), [
          ['Marketing Manager', 'Northwind Traders', 'Mar 2019', null, 1], ['Content Writer', 'Blue Finch', 'Jun 2016', 'Feb 2019', 1],
        ]);
        assert.deepEqual(content.education.map((school) => [school.institution, school.startDate, school.endDate]), [['University of Oregon', '2012', '2016']]);
        assert.deepEqual(content.skills.flatMap(({ keywords }) => keywords), ['Copywriting', 'Figma', 'Excel']);
        assert.deepEqual(review?.notImported, []);
      });
    });
  }
});

describe('dates in a column of their own', () => {
  it('at the left they stay beside their job', () => {
    const rows: [string, string][] = [
      ['', 'EXPERIENCE'], ['03/2019 - nay', 'Marketing Manager'], ['', 'Northwind Traders'], ['', 'Led a team of five'], ['06/2016 - 02/2019', 'Content Writer'], ['', 'Blue Finch'],
      ['', 'EDUCATION'], ['2012 - 2016', 'University of Oregon'], ['', 'BA in Journalism'], ['2009 - 2012', 'Lakeside High School'],
    ];
    const spans = rows.flatMap(([dates, text], index) => {
      const y = 780 - index * 16;
      return [...(dates ? [{ x: 50, y, width: dates.length * 5, height: 10, text: dates }] : []), { x: 200, y, width: text.length * 5, height: 10, text }];
    });
    const lines = reconstructPdfPageLines(spans, WIDTH, 842);
    assert.deepEqual(lines, rows.map(([dates, text]) => [dates, text].filter(Boolean).join('  ')));
  });
});

it('a title over the name comes after it', () => {
  const lines = reconstructPdfPageLines(set(['Marketing Manager', { text: 'Maya Lindqvist', size: 20, gap: 10 }, 'maya@example.com', ...jobs(LONG)]), WIDTH, 842);
  assert.deepEqual(lines.slice(0, 3), ['Maya Lindqvist', 'Marketing Manager', 'maya@example.com']);
});

it('a name and a title of one size are two lines', () => {
  const lines = reconstructPdfPageLines(set([{ text: 'Maya Lindqvist', size: 18 }, { text: 'Marketing Manager', size: 18 }, 'maya@example.com', ...jobs(LONG)]), WIDTH, 842);
  assert.deepEqual(lines.slice(0, 2), ['Maya Lindqvist', 'Marketing Manager']);
});

it('a real side column with a few dates stays a column', () => {
  const side = set([...NAME, head('CONTACT'), 'maya@example.com', head('EDUCATION'), 'University of Oregon', '2012 - 2016', 'Lakeside High School', '2009 - 2012', head('SKILLS'), 'Figma'], LEFT);
  const main = set(jobs(LONG).slice(0, 9), RIGHT);
  const lines = reconstructPdfPageLines([...side, ...main], WIDTH, 842);
  assert.deepEqual(lines.slice(2, 10), ['CONTACT', 'maya@example.com', 'EDUCATION', 'University of Oregon', '2012 - 2016', 'Lakeside High School', '2009 - 2012', 'SKILLS']);
});

it('a short side column beside a long page stays a column', () => {
  const side = set([{ text: 'Maya Lindqvist', size: 16 }, head('CONTACT'), 'maya@example.com', head('SKILLS'), 'Copywriting', 'Figma', head('LANGUAGES'), 'Swedish - Native'], LEFT);
  const years = [2023, 2020, 2017, 2014, 2011, 2008, 2005, 2002];
  const main = set([head('EXPERIENCE'), ...years.flatMap((year, index): Item[] => ['Marketing Manager', `Northwind Traders ${index + 1}`, `${year - 2} - ${year}`, '• Led a team of five'])], { ...RIGHT, leading: 13 });
  assert.ok(side.length < (side.length + main.length) * 0.2);
  const { content } = parseResumeText(reconstructPdfPageLines([...side, ...main], WIDTH, 842).join('\n'));
  assert.deepEqual(content.experience.map(({ company, startDate }) => [company, startDate]), years.map((year, index) => [`Northwind Traders ${index + 1}`, `${year - 2}`]));
  assert.deepEqual(content.skills.flatMap(({ keywords }) => keywords), ['Copywriting', 'Figma']);
});
