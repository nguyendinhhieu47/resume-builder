// Dev-only: tiles PNG/WebP files into one image. Usage: node scripts/montage.mjs <out.png> <cols> <tileWidth> <files...>
import sharp from 'sharp';
const [out, colsArg, wArg, ...files] = process.argv.slice(2);
const cols = Number(colsArg);
const w = Number(wArg);
const h = Math.round((w * 906) / 640);
const tiles = await Promise.all(files.map((f) => sharp(f).resize(w, h, { fit: 'contain', background: '#888' }).png().toBuffer()));
const rows = Math.ceil(tiles.length / cols);
await sharp({ create: { width: cols * (w + 6), height: rows * (h + 6), channels: 3, background: '#666' } })
  .composite(tiles.map((input, i) => ({ input, left: (i % cols) * (w + 6), top: Math.floor(i / cols) * (h + 6) })))
  .png()
  .toFile(out);
