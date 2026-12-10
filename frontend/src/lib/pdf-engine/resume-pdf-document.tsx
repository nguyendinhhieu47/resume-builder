/**
 * @file resume-pdf-document.tsx
 * @description Single Source of Truth Resume PDF Document rendered 100% on the Frontend
 * via `@formepdf/react` + `@formepdf/core` WASM across all 32 template specs, supporting
 * 1-col, 2-col (left/right sidebar), labeled-rows, ruled-grid, 3 header placements,
 * colored sidebars, custom section ordering & headings, and semantic `PageMap` focus sync.
 */

import React from 'react';
import { Document, Page, View, Text, Fixed } from '@formepdf/react';
import type { FontRegistration } from '@formepdf/react';
import type { CvDetail, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import { resolveDocumentLanguage, type AppLocale } from '@/i18n/locales';
import {
  buildUniqueHeaderContacts,
  resolveEffectiveSectionOrder,
} from '@/lib/resume-presets';
import {
  detectCjkFontPack,
  renderElementToPdfWithPageMap,
  resolveCombinedPdfFonts,
  type PdfFontCategory,
} from './forme-client';
import { getDocumentPdfLabels } from './pdf-labels';
import { type PageMap } from './page-map';
import { buildResumeHeader } from './pdf-headers';
import { buildResumePdfSections, type ActivePdfHighlight } from './pdf-sections';
import {
  defaultFontCategoryForTemplate,
  resolvePdfPalette,
  type ResumePdfLabels,
} from './pdf-theme';
import { getTemplateSpec } from './template-specs';

export type { ResumePdfLabels } from './pdf-theme';
export type { PageMap, PageMapNode, PageMapFieldNode, PageMapFieldTarget, PageMapTarget, PdfFieldStyleMeta } from './page-map';
export type { ActivePdfHighlight } from './pdf-sections';

export const TWO_COL_SIDEBAR_KEYS = new Set<ResumeSectionOrderKey>([
  'skills',
  'languages',
  'certifications',
  'awards',
  'interests',
]);

export interface ResumeFormeTreeProps {
  cv: CvDetail;
  docLang: AppLocale;
  fontCategory: PdfFontCategory;
  fontFamily: string;
  fonts: FontRegistration[];
  labels: ResumePdfLabels;
  activeHighlight?: ActivePdfHighlight | null;
}

/**
 * Plain function returning concrete `<Document>` React elements directly (not a JSX wrapper
 * component) so `collectFormeSourceMap` walks the exact element references seen by `serialize()`.
 */
export function buildResumeFormeDocument({
  cv,
  docLang,
  fontCategory,
  fontFamily,
  fonts,
  labels,
  activeHighlight,
}: ResumeFormeTreeProps): React.ReactElement {
  const tpl = cv.templateId || 'harvard-ats-clean';
  const design = cv.designConfig;
  const spec = getTemplateSpec(tpl);
  const palette = resolvePdfPalette(tpl, design?.primaryColor);

  const isTwoCol = spec.columns === 2;
  const sidebarRight = design?.sidebarPosition
    ? design.sidebarPosition === 'right'
    : spec.defaultSidebarSide === 'right';

  const paperSize = design?.paperSize === 'letter' ? 'Letter' : 'A4';
  const pageWidthPt = paperSize === 'Letter' ? 612 : 595.28;
  const marginMm = design?.marginMm ?? spec.defaultMarginMm;
  const marginPt = Math.round(marginMm * 2.83465);
  const fullContentWidthPt = pageWidthPt - marginPt * 2;
  const twoColGapPt = 14;
  const mainWidthPt =
    (fullContentWidthPt - twoColGapPt) * ((100 - spec.sidebarWidthPct) / 100);
  const sideOuterWidthPt =
    (fullContentWidthPt - twoColGapPt) * (spec.sidebarWidthPct / 100);

  const baseFs = design?.fontSize ?? spec.defaultBaseFontSize;
  const subFs = baseFs - 1;
  const sumFs = baseFs - 0.5;
  const secFs = baseFs + 0.5;
  const lineH = spec.defaultLineHeight;

  const { personalInfo } = cv.content;
  const tplDisplayName = labels.templateName || tpl;

  const contacts = buildUniqueHeaderContacts(cv.content);
  const orderedKeys = resolveEffectiveSectionOrder(design);

  const sectionIndexMap = new Map<ResumeSectionOrderKey, number>();
  orderedKeys.forEach((k, idx) => sectionIndexMap.set(k, idx + 1));

  const docLabels = getDocumentPdfLabels(docLang);
  const effectiveLabels: ResumePdfLabels = { ...docLabels, ...labels };

  const sections = buildResumePdfSections({
    content: cv.content,
    spec,
    skillStyleOverride: design?.skillStyle,
    isTwoCol,
    sidebarKeys: TWO_COL_SIDEBAR_KEYS,
    sectionIndexMap,
    baseFs,
    subFs,
    sumFs,
    secFs,
    lineH,
    fontCategory,
    palette,
    labels: effectiveLabels,
    activeHighlight,
  });

  const mainChildren = orderedKeys
    .filter((k) => !TWO_COL_SIDEBAR_KEYS.has(k))
    .map((k) => <React.Fragment key={k}>{sections[k]}</React.Fragment>);

  const sideChildren = orderedKeys
    .filter((k) => TWO_COL_SIDEBAR_KEYS.has(k))
    .map((k) => <React.Fragment key={k}>{sections[k]}</React.Fragment>);

  const renderMainHeader = spec.headerPlacement === 'main-only' && isTwoCol;
  const renderSidebarHeader = spec.headerPlacement === 'sidebar-only' && isTwoCol;
  const renderFullWidthHeader = !isTwoCol || spec.headerPlacement === 'full-width';

  const sideWidthPct = `${spec.sidebarWidthPct}%`;
  const mainWidthPct = `${100 - spec.sidebarWidthPct}%`;

  const hasSidebarBox =
    spec.sidebarStyle === 'tinted' ||
    spec.sidebarStyle === 'solid-primary' ||
    spec.sidebarStyle === 'solid-dark';

  const sidebarBorderStyle =
    spec.sidebarStyle === 'bordered'
      ? sidebarRight
        ? { borderLeftWidth: 1, borderColor: palette.secRule, paddingLeft: 12 }
        : { borderRightWidth: 1, borderColor: palette.secRule, paddingRight: 12 }
      : {};

  const sidebarInnerWidthPt =
    sideOuterWidthPt -
    (hasSidebarBox ? 22 : 0) -
    (spec.sidebarStyle === 'bordered' ? 12 : 0);

  const mainColumn = (
    <View style={{ width: mainWidthPct }}>
      {renderMainHeader
        ? buildResumeHeader({
            cv,
            spec,
            palette,
            contacts,
            baseFs,
            fontCategory,
            isSidebar: false,
            availableWidthPt: mainWidthPt,
          })
        : null}
      {mainChildren}
    </View>
  );

  const sideColumn = (
    <View
      style={{
        width: sideWidthPct,
        ...(hasSidebarBox
          ? {
              backgroundColor: palette.sidebarBg,
              padding: 11,
              borderRadius: spec.id === 'brutalist-mono' ? 0 : 4,
            }
          : {}),
        ...sidebarBorderStyle,
      }}
    >
      {renderSidebarHeader
        ? buildResumeHeader({
            cv,
            spec,
            palette,
            contacts,
            baseFs,
            fontCategory,
            isSidebar: true,
            availableWidthPt: sidebarInnerWidthPt,
          })
        : null}
      {sideChildren}
    </View>
  );

  return (
    <Document
      lang={docLang}
      title={personalInfo.fullName || cv.title || 'Resume'}
      author={personalInfo.fullName || effectiveLabels.candidateFallback || 'Candidate'}
      creator="EzCV by Kassa"
      tagged
      fonts={fonts}
      style={{
        fontFamily,
        fontSize: baseFs,
        color: palette.bodyInk,
        lineHeight: lineH,
        minOrphanLines: 2,
        minWidowLines: 2,
      }}
    >
      <Page
        size={paperSize}
        margin={{
          top: spec.pageTopBarWidth ? Math.max(marginPt, 32) : marginPt,
          right: marginPt,
          bottom: marginPt + 14,
          left: marginPt,
        }}
        style={{ backgroundColor: palette.pageBg }}
      >
        {spec.pageTopBarWidth ? (
          <Fixed
            position="header"
            style={{
              height: spec.pageTopBarWidth,
              backgroundColor: palette.hdrRule,
              marginBottom: 8,
            }}
          >
            <Text style={{ fontSize: 1, color: palette.hdrRule }}> </Text>
          </Fixed>
        ) : null}

        {renderFullWidthHeader
          ? buildResumeHeader({
              cv,
              spec,
              palette,
              contacts,
              baseFs,
              fontCategory,
              isSidebar: false,
              availableWidthPt: fullContentWidthPt,
            })
          : null}

        {isTwoCol ? (
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
            {sidebarRight ? (
              <>
                {mainColumn}
                {sideColumn}
              </>
            ) : (
              <>
                {sideColumn}
                {mainColumn}
              </>
            )}
          </View>
        ) : (
          <View>
            {orderedKeys.map((k) => (
              <React.Fragment key={k}>{sections[k]}</React.Fragment>
            ))}
          </View>
        )}

        <Fixed
          position="footer"
          style={{
            paddingTop: 6,
            borderTopWidth: 0.6,
            borderColor: palette.chromeRule,
            flexDirection: 'row',
            justifyContent: 'space-between',
          }}
        >
          <Text style={{ fontSize: 8.5, fontStyle: 'italic', color: palette.chromeInk }}>
            {personalInfo.fullName || effectiveLabels.candidateFallback || 'Candidate'} —{' '}
            {effectiveLabels.confidentialResume || 'Confidential Resume'}
          </Text>
          <Text style={{ fontSize: 8.5, fontStyle: 'italic', color: palette.chromeInk }}>
            {tplDisplayName} ·{' '}
            {(effectiveLabels.pagePattern || 'Page {page} of {total}')
              .replace('{page}', '{{pageNumber}}')
              .replace('{total}', '{{totalPages}}')}
          </Text>
        </Fixed>
      </Page>
    </Document>
  );
}

let lastCacheKey = '';
let lastCachedResult: { blob: Blob; pageMap: PageMap } | null = null;

export async function generateResumePdfWithPageMap(
  cv: CvDetail,
  labels: ResumePdfLabels = {},
  options?: { activeHighlight?: ActivePdfHighlight | null }
): Promise<{ blob: Blob; pageMap: PageMap }> {
  const activeHighlight = options?.activeHighlight ?? null;
  const key = JSON.stringify({
    templateId: cv.templateId,
    designConfig: cv.designConfig,
    content: cv.content,
    labels,
    activeHighlight,
  });
  if (key === lastCacheKey && lastCachedResult) {
    return lastCachedResult;
  }

  const docLang = resolveDocumentLanguage(
    cv.designConfig?.documentLanguage,
    labels.docLang || 'en'
  );
  const fontCat: PdfFontCategory =
    cv.designConfig?.fontFamily || defaultFontCategoryForTemplate(cv.templateId);
  const cjkPack = detectCjkFontPack(JSON.stringify(cv.content), docLang);
  const { fontFamily, fonts } = await resolveCombinedPdfFonts(fontCat, cjkPack);

  const result = await renderElementToPdfWithPageMap(
    buildResumeFormeDocument({
      cv,
      docLang,
      fontCategory: fontCat,
      fontFamily,
      fonts,
      labels,
      activeHighlight,
    }),
    {
      embedData: {
        format: 'ezcv-resume',
        version: 1,
        title: cv.title,
        templateId: cv.templateId,
        designConfig: cv.designConfig,
        content: cv.content,
      },
    }
  );
  lastCacheKey = key;
  lastCachedResult = result;
  return result;
}

export async function generateResumePdfBlob(
  cv: CvDetail,
  labels: ResumePdfLabels = {}
): Promise<Blob> {
  const { blob } = await generateResumePdfWithPageMap(cv, labels);
  return blob;
}
