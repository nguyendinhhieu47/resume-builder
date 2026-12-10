import 'server-only';

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import React from 'react';
import type { FontRegistration } from '@formepdf/react';
import {
  CoverLetterContentSchema,
  type CoverLetterContent,
  type CoverLetterDetail,
} from '@/contracts/cover-letter.contract';
import {
  DesignConfigSchema,
  type CvDetail,
  type DesignConfig,
} from '@/contracts/cv.contract';
import {
  normalizeLocale,
  resolveDocumentLanguage,
  type AppLocale,
} from '@/i18n/locales';
import { sanitizeImportedCvContent } from '@/lib/cv-import/normalize-cv';
import { loadCjkFontBuffer } from './cjk-font-loader.server';
import { CoverLetterTree } from './cover-letter-pdf-document';
import {
  CJK_PACK_FAMILIES,
  LATIN_FONT_FILES,
  detectCjkFontPack,
  type CjkFontPackId,
  type PdfFontCategory,
} from './forme-client';
import {
  buildSafePdfFilename,
  sanitizeServerAvatarDataUri,
} from './internal-render-helpers';
import { defaultFontCategoryForTemplate } from './pdf-theme';
import { buildResumeFormeDocument } from './resume-pdf-document';

export interface ServerPdfRenderRequest {
  id?: string;
  docType?: string;
  title?: string;
  slug?: string;
  templateId?: string;
  designConfig?: unknown;
  content?: unknown;
  locale?: string;
}

const localFontDataUriCache = new Map<string, Promise<string>>();
let serverWasmReadyPromise: Promise<typeof import('@formepdf/core/worker')> | null = null;

async function getServerFormeEngine(): Promise<typeof import('@formepdf/core/worker')> {
  if (!serverWasmReadyPromise) {
    serverWasmReadyPromise = Promise.all([
      import('@formepdf/core/worker'),
      readFile(path.join(process.cwd(), 'public', 'forme_bg.wasm')),
    ])
      .then(async ([forme, wasmBytes]) => {
        await forme.init(wasmBytes);
        return forme;
      })
      .catch((err) => {
        serverWasmReadyPromise = null;
        throw err;
      });
  }
  return serverWasmReadyPromise;
}

function loadLocalFontDataUri(publicRelPath: string): Promise<string> {
  const cached = localFontDataUriCache.get(publicRelPath);
  if (cached) return cached;

  const cleanRel = publicRelPath.replace(/^\/+/, '');
  const fullPath = path.join(process.cwd(), 'public', cleanRel);
  const promise = readFile(fullPath)
    .then((buf) => `data:font/ttf;base64,${buf.toString('base64')}`)
    .catch((err) => {
      localFontDataUriCache.delete(publicRelPath);
      throw err;
    });

  localFontDataUriCache.set(publicRelPath, promise);
  return promise;
}

async function resolveServerPdfFonts(
  category: PdfFontCategory,
  cjkPack: CjkFontPackId | null
): Promise<{ fontFamily: string; fonts: FontRegistration[] }> {
  const latinSpec = LATIN_FONT_FILES[category];
  const latinFontsPromise: Promise<FontRegistration[]> = Promise.all(
    latinSpec.files.map(async (f) => ({
      family: latinSpec.family,
      src: await loadLocalFontDataUri(f.src),
      fontWeight: f.fontWeight,
      fontStyle: f.fontStyle,
    }))
  );

  const cjkFontsPromise: Promise<{ family: string; fonts: FontRegistration[] } | null> =
    cjkPack
      ? loadCjkFontBuffer(cjkPack)
          .then((buf) => {
            const family = CJK_PACK_FAMILIES[cjkPack];
            const src = `data:font/ttf;base64,${Buffer.from(buf).toString('base64')}`;
            return {
              family,
              fonts: [
                { family, src, fontWeight: 'normal', fontStyle: 'normal' },
                { family, src, fontWeight: 'bold', fontStyle: 'normal' },
                { family, src, fontWeight: 'normal', fontStyle: 'italic' },
                { family, src, fontWeight: 'bold', fontStyle: 'italic' },
              ] satisfies FontRegistration[],
            };
          })
          .catch(() => null)
      : Promise.resolve(null);

  const [latinFonts, cjk] = await Promise.all([latinFontsPromise, cjkFontsPromise]);
  if (!cjk) {
    return { fontFamily: latinSpec.family, fonts: latinFonts };
  }
  return {
    fontFamily: `${latinSpec.family}, ${cjk.family}`,
    fonts: [...latinFonts, ...cjk.fonts],
  };
}

function normalizeCoverLetterContent(raw: unknown): CoverLetterContent {
  const parsed = CoverLetterContentSchema.safeParse(raw);
  if (parsed.success) {
    return parsed.data;
  }
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const senderRaw =
    obj.sender && typeof obj.sender === 'object' ? (obj.sender as Record<string, unknown>) : {};
  return CoverLetterContentSchema.parse({
    ...obj,
    sender: {
      fullName:
        typeof senderRaw.fullName === 'string' && senderRaw.fullName.trim()
          ? senderRaw.fullName.trim()
          : 'Candidate',
      ...senderRaw,
    },
  });
}

/**
 * Renders a resume or cover letter document to PDF bytes on the Node.js server using `@formepdf`.
 */
export async function renderDocumentPdfOnServer(
  input: ServerPdfRenderRequest
): Promise<{ pdf: Uint8Array; filename: string }> {
  const docType: 'resume' | 'cover_letter' =
    input.docType === 'cover_letter' ? 'cover_letter' : 'resume';
  const title =
    typeof input.title === 'string' && input.title.trim()
      ? input.title.trim()
      : docType === 'cover_letter'
        ? 'Untitled Cover Letter'
        : 'Untitled Resume';
  const slug = typeof input.slug === 'string' && input.slug.trim() ? input.slug.trim() : title;
  const templateId =
    typeof input.templateId === 'string' && input.templateId.trim()
      ? input.templateId.trim()
      : 'harvard-ats-clean';

  const designParsed = DesignConfigSchema.safeParse(input.designConfig);
  const designConfig: DesignConfig | undefined = designParsed.success
    ? designParsed.data
    : undefined;

  const uiLocale: AppLocale = input.locale ? normalizeLocale(input.locale) : 'en';
  const nowIso = new Date().toISOString();
  const docId =
    typeof input.id === 'string' && input.id.trim()
      ? input.id.trim()
      : '00000000-0000-0000-0000-000000000000';

  const forme = await getServerFormeEngine();

  if (docType === 'cover_letter') {
    const content = normalizeCoverLetterContent(input.content);
    const letter: CoverLetterDetail = {
      id: docId,
      docType: 'cover_letter',
      title,
      slug,
      templateId,
      designConfig,
      content,
      isPublic: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const fontCat: PdfFontCategory = designConfig?.fontFamily || 'serif';
    const preferredLang =
      designConfig?.documentLanguage && designConfig.documentLanguage !== 'auto'
        ? designConfig.documentLanguage
        : input.locale
          ? uiLocale
          : undefined;
    const cjkPack = detectCjkFontPack(JSON.stringify(content), preferredLang);
    const { fontFamily, fonts } = await resolveServerPdfFonts(fontCat, cjkPack);

    const element = React.createElement(CoverLetterTree, {
      letter,
      fontCategory: fontCat,
      fontFamily,
      fonts,
    });
    const pdf = await forme.renderDocument(element);
    return { pdf, filename: buildSafePdfFilename(slug, 'cover_letter') };
  }

  const sanitizedContent = sanitizeImportedCvContent(input.content);
  sanitizedContent.personalInfo.avatar = sanitizeServerAvatarDataUri(
    sanitizedContent.personalInfo.avatar
  );

  const cv: CvDetail = {
    id: docId,
    docType: 'resume',
    title,
    slug,
    templateId,
    status: 'draft',
    atsScore: null,
    designConfig,
    content: sanitizedContent,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const docLang = resolveDocumentLanguage(designConfig?.documentLanguage, uiLocale);
  const fontCat: PdfFontCategory =
    designConfig?.fontFamily || defaultFontCategoryForTemplate(templateId);
  const cjkPack = detectCjkFontPack(JSON.stringify(sanitizedContent), docLang);
  const { fontFamily, fonts } = await resolveServerPdfFonts(fontCat, cjkPack);

  const element = buildResumeFormeDocument({
    cv,
    docLang,
    fontCategory: fontCat,
    fontFamily,
    fonts,
    labels: { docLang },
    activeHighlight: null,
  });

  const pdf = await forme.renderDocument(element, {
    embedData: {
      format: 'ezcv-resume',
      version: 1,
      title: cv.title,
      templateId: cv.templateId,
      designConfig: cv.designConfig,
      content: cv.content,
    },
  });

  return { pdf, filename: buildSafePdfFilename(slug, 'resume') };
}
