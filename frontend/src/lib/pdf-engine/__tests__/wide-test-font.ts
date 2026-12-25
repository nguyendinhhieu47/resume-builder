/**
 * @file wide-test-font.ts
 * @description A tiny TrueType font for tests: every Chinese, Japanese and Korean character is one
 * square, as wide as the font size. The real fonts come from a CDN, which tests must not need.
 */

const UNITS_PER_EM = 1000;

const u16 = (...values: number[]): Buffer => {
  const out = Buffer.alloc(values.length * 2);
  values.forEach((value, index) => out.writeUInt16BE(value & 0xffff, index * 2));
  return out;
};
const u32 = (...values: number[]): Buffer => {
  const out = Buffer.alloc(values.length * 4);
  values.forEach((value, index) => out.writeUInt32BE(value >>> 0, index * 4));
  return out;
};

/** Character ranges that all show the square (cmap format 13: many characters, one glyph). */
function cmapTable(): Buffer {
  const ranges = [[0x3000, 0x9fff], [0xac00, 0xd7a3], [0xff00, 0xffef]];
  const groups = ranges.map(([first, last]) => u32(first, last, 1));
  const subtable = Buffer.concat([u16(13, 0), u32(16 + groups.length * 12, 0, groups.length), ...groups]);
  return Buffer.concat([u16(0, 1), u16(3, 10), u32(12), subtable]);
}

/** Two glyphs: an empty `.notdef` and a square. */
function glyphTables(): { glyf: Buffer; loca: Buffer } {
  const square = Buffer.concat([
    u16(1, 50, -100, 950, 800), // one contour and its bounds
    u16(3, 0), // last point, no instructions
    Buffer.from([1, 1, 1, 1]), // four points on the curve
    u16(50, 0, 900, 0), // x steps
    u16(-100, 900, 0, -900), // y steps
  ]);
  return { glyf: square, loca: u32(0, 0, square.length) };
}

function nameTable(): Buffer {
  const names = ([[1, 'Wide Test'], [2, 'Regular'], [4, 'Wide Test'], [6, 'WideTest']] as const).map(([id, text]) => ({
    id,
    text: Buffer.from(text, 'utf16le').swap16(),
  }));
  let offset = 0;
  const records = names.map(({ id, text }) => {
    const record = u16(3, 1, 0x409, id, text.length, offset);
    offset += text.length;
    return record;
  });
  return Buffer.concat([u16(0, names.length, 6 + names.length * 12), ...records, ...names.map(({ text }) => text)]);
}

export function buildWideTestFont(): Buffer {
  const { glyf, loca } = glyphTables();
  const tables: Record<string, Buffer> = {
    'OS/2': Buffer.concat([
      u16(4, UNITS_PER_EM, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0),
      Buffer.alloc(10),
      u32(0, 0, 0, 0),
      Buffer.from('TEST'),
      u16(0x40, 0x3000, 0xffef, 880, -120, 0, 880, 120),
      u32(0, 0),
      u16(500, 700, 0, 0x20, 1),
    ]),
    cmap: cmapTable(),
    glyf,
    head: Buffer.concat([u32(0x00010000, 0x00010000, 0, 0x5f0f3cf5), u16(0, UNITS_PER_EM), Buffer.alloc(16), u16(50, -100, 950, 800, 0, 8, 2, 1, 0)]),
    hhea: Buffer.concat([u32(0x00010000), u16(880, -120, 0, UNITS_PER_EM, 50, 50, 950, 1, 0, 0, 0, 0, 0, 0, 0, 2)]),
    hmtx: u16(UNITS_PER_EM, 0, UNITS_PER_EM, 50),
    loca,
    maxp: Buffer.concat([u32(0x00010000), u16(2, 4, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]),
    name: nameTable(),
    post: Buffer.concat([u32(0x00030000, 0), u16(-75, 50), u32(0, 0, 0, 0, 0)]),
  };
  const tags = Object.keys(tables).sort();
  let offset = 12 + tags.length * 16;
  const directory: Buffer[] = [u32(0x00010000), u16(tags.length, 128, 3, tags.length * 16 - 128)];
  const body: Buffer[] = [];
  for (const tag of tags) {
    const data = tables[tag];
    const padded = Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4)]);
    directory.push(Buffer.from(tag), u32(0, offset, data.length));
    body.push(padded);
    offset += padded.length;
  }
  return Buffer.concat([...directory, ...body]);
}
