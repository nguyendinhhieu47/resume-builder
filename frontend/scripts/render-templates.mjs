// Dev-only: renders CV templates with the real PDF engine and writes preview images.
//
//   npm run render:templates -- --ids <id,id|cover-all|photo-all> --out <dir>
//                               [--role <sample role> | --payload <json file>] [--pages all] [--width <px>] [--pdf]
//
// Without --role or --payload a template is drawn with the person on its cover: a historical
// figure (src/lib/cover-samples), or for a photo template a folk-tale one (src/lib/role-samples).
//
// Writes <out>/<id>.webp (page 1, 640×906). With --pages all it also writes
// <out>/<id>-p<n>.png for every page. The engine runs in this Node process (same WASM
// as the server renderer), so no dev server or secrets are needed.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
// Compiles the TSX, and finds `@/` and imports without an extension.
import '../src/lib/pdf-engine/__tests__/load-tsx.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) out[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (!args.ids || !args.out) {
  console.error('Usage: --ids <id,id|cover-all|photo-all> --out <dir> [--role <role>|--payload <file>] [--pages all]');
  process.exit(1);
}

const { buildResumeFormeDocument } = await import('../src/lib/pdf-engine/resume-pdf-document.tsx');
const { fitPages, pageUse } = await import('../src/lib/pdf-engine/fit-pages.ts');
const { LATIN_FONT_FILES } = await import('../src/lib/pdf-engine/forme-client.ts');
const { defaultFontCategoryForTemplate } = await import('../src/lib/pdf-engine/pdf-theme.ts');
const { sanitizeImportedCvContent } = await import('../src/lib/cv-import/normalize-cv.ts');
const { DesignConfigSchema } = await import('../src/contracts/cv.contract.ts');

const covers = await import('../src/lib/cover-samples/index.ts');
const samples = await import('../src/lib/role-samples/index.ts');

function resolveIds(raw) {
  if (raw === 'cover-all') return Object.keys(covers.COVER_FIGURE);
  if (raw === 'photo-all') return Object.keys(samples.TEMPLATE_PREVIEW_ROLE);
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

function avatarDataUri(role) {
  const file = resolve(root, 'public', 'samples', 'avatars', `${role}.png`);
  return `data:image/png;base64,${readFileSync(file).toString('base64')}`;
}

function payloadFor(id) {
  if (args.payload) return JSON.parse(readFileSync(resolve(process.cwd(), args.payload), 'utf8'));
  if (!args.role && Object.hasOwn(covers.COVER_FIGURE, id)) return covers.createCoverCv(id);
  const role = args.role || samples.TEMPLATE_PREVIEW_ROLE[id];
  if (!role) throw new Error(`No --payload/--role and no preview role for ${id}`);
  const sample = samples.createRoleSampleCv(role);
  sample.content.personalInfo.avatar = avatarDataUri(role);
  return sample;
}

async function loadFonts(category) {
  const spec = LATIN_FONT_FILES[category];
  return {
    fontFamily: spec.family,
    fonts: spec.files.map((f) => ({
      family: spec.family,
      src: `data:font/ttf;base64,${readFileSync(resolve(root, 'public', f.src.replace(/^\/+/, ''))).toString('base64')}`,
      fontWeight: f.fontWeight,
      fontStyle: f.fontStyle,
    })),
  };
}

async function renderPdf(id, payload, forme) {
  const parsedDesign = DesignConfigSchema.safeParse(payload.designConfig ?? {});
  const designConfig = parsedDesign.success ? parsedDesign.data : undefined;
  const content = sanitizeImportedCvContent(payload.content);
  const nowIso = '2026-01-01T00:00:00.000Z';
  const cv = {
    id: '00000000-0000-0000-0000-000000000000',
    docType: 'resume',
    title: payload.title || 'Preview',
    slug: 'preview',
    templateId: id,
    status: 'draft',
    atsScore: null,
    designConfig,
    content,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const docLang = designConfig?.documentLanguage && designConfig.documentLanguage !== 'auto' ? designConfig.documentLanguage : 'vi';
  const fontCategory = designConfig?.fontFamily || defaultFontCategoryForTemplate(id);
  const { fontFamily, fonts } = await loadFonts(fontCategory);
  const { pdf } = await fitPages(
    (look) =>
      forme.renderDocumentWithLayout(
        buildResumeFormeDocument({
          cv,
          docLang,
          fontCategory,
          fontFamily,
          fonts,
          labels: { docLang },
          activeHighlight: null,
          look,
        })
      ),
    ({ layout }) => pageUse(layout)
  );
  return pdf;
}

async function rasterise(pdfBytes, widthPx, pages) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(pdfBytes), verbosity: 0 }).promise;
  const count = pages === 'all' ? doc.numPages : 1;
  const out = [];
  for (let p = 1; p <= count; p++) {
    const page = await doc.getPage(p);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: widthPx / base.width });
    const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    out.push(canvas.toBuffer('image/png'));
  }
  return { pngs: out, numPages: doc.numPages };
}

const forme = await import('@formepdf/core/worker');
await forme.init(readFileSync(resolve(root, 'public', 'forme_bg.wasm')));

const outDir = resolve(process.cwd(), args.out);
mkdirSync(outDir, { recursive: true });
for (const id of resolveIds(args.ids)) {
  const pdf = await renderPdf(id, payloadFor(id), forme);
  const { pngs, numPages } = await rasterise(pdf, Number(args.width || 640), args.pages);
  await sharp(pngs[0]).resize(640, 906, { fit: 'cover', position: 'top' }).webp({ quality: 82 }).toFile(resolve(outDir, `${id}.webp`));
  if (args.pdf) writeFileSync(resolve(outDir, `${id}.pdf`), pdf);
  if (args.pages === 'all') pngs.forEach((png, i) => writeFileSync(resolve(outDir, `${id}-p${i + 1}.png`), png));
  console.log(`${id}: ${numPages} page(s)`);
}
