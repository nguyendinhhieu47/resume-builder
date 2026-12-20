// Dev-only: pixel-compares two render folders (same file names). Usage: node scripts/compare-renders.mjs <a> <b>
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
const [a, b] = process.argv.slice(2).map((p) => resolve(process.cwd(), p));
let bad = 0;
for (const f of readdirSync(a).filter((n) => /\.(png|webp)$/.test(n))) {
  const [x, y] = await Promise.all([a, b].map((d) => sharp(resolve(d, f)).raw().toBuffer({ resolveWithObject: true })));
  let diff = 0;
  if (x.data.length !== y.data.length) diff = -1;
  else for (let i = 0; i < x.data.length; i += x.info.channels) if (x.data[i] !== y.data[i] || x.data[i + 1] !== y.data[i + 1] || x.data[i + 2] !== y.data[i + 2]) diff++;
  if (diff !== 0) bad++;
  console.log(`${f}: ${diff === -1 ? 'size differs' : diff + ' px differ'}`);
}
process.exit(bad ? 1 : 0);
