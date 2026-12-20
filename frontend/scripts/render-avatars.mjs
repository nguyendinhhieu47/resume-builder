/**
 * Rasterises the illustrated sample portraits (scripts/avatars/<role>.svg) to
 * public/samples/avatars/<role>.png, 256x256, palette PNG kept under 40 KB.
 * Usage: npm run render:avatars
 */
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'scripts', 'avatars');
const outDir = join(root, 'public', 'samples', 'avatars');
mkdirSync(outDir, { recursive: true });

for (const file of readdirSync(srcDir).filter((f) => f.endsWith('.svg')).sort()) {
  const out = join(outDir, file.replace(/\.svg$/, '.png'));
  await sharp(readFileSync(join(srcDir, file)), { density: 144 })
    .resize(256, 256)
    .png({ palette: true, compressionLevel: 9, effort: 10 })
    .toFile(out);
  const kb = statSync(out).size / 1024;
  if (kb > 40) throw new Error(`${out} is ${kb.toFixed(1)} KB (limit 40 KB)`);
  console.log(`${file} -> ${out} (${kb.toFixed(1)} KB)`);
}
