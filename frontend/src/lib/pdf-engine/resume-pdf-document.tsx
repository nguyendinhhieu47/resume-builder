/**
 * @file resume-pdf-document.tsx
 * @description Single Source of Truth Resume PDF Document rendered 100% on the Frontend
 * via `@formepdf/react` + `@formepdf/core` WASM across all template specs, supporting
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
  combinedPdfFonts,
  type PdfFontCategory,
} from './forme-client';
import { getDocumentPdfLabels } from './pdf-labels';
import { shownEntries } from '../cv-entries';
import { type PageMap } from './page-map';
import { buildContactItems } from './contact-items';
import { hasLongRun, hasWideText } from './contact-layout';
import { buildResumeHeader } from './pdf-headers';
import { buildPhotoResumeHeader } from './pdf-headers-photo';
import { buildResumePdfSections, type ActivePdfHighlight } from './pdf-sections';
import {
  defaultFontCategoryForTemplate,
  resolvePdfPalette,
  type ResumePdfLabels,
} from './pdf-theme';
import { pdfAttachment } from './shown-cv';
import { computeSidebarStripe, encodePlainPng, encodeStripePng } from './sidebar-stripe';
import { getTemplateSpec } from './template-specs';
import { isPhotoHeaderStyle, resolveTwoColGapPt, templateSidebarKeys } from './photo-layout';

export type { ResumePdfLabels } from './pdf-theme';
export type { PageMap, PageMapNode, PageMapFieldNode, PageMapFieldTarget, PageMapTarget, PdfFieldStyleMeta } from './page-map';
export type { ActivePdfHighlight } from './pdf-sections';


export interface ResumeFormeTreeProps {
  cv: CvDetail;
  docLang: AppLocale;
  fontCategory: PdfFontCategory;
  fontFamily: string;
  fonts: FontRegistration[];
  labels: ResumePdfLabels;
  activeHighlight?: ActivePdfHighlight | null;
  /** For the person who is writing the CV: says where the name goes. Never for a file that is sent. */
  showsPlaceholders?: boolean;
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
  showsPlaceholders = false,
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
  const twoColGapPt = resolveTwoColGapPt(spec);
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

  const orderedKeys = resolveEffectiveSectionOrder(design);
  const sidebarKeys = templateSidebarKeys(spec);

  const sectionIndexMap = new Map<ResumeSectionOrderKey, number>();
  orderedKeys.forEach((k, idx) => sectionIndexMap.set(k, idx + 1));

  const docLabels = getDocumentPdfLabels(docLang);
  const effectiveLabels: ResumePdfLabels = { ...docLabels, ...labels };
  const contacts = buildUniqueHeaderContacts(cv.content, effectiveLabels);

  const sidebarBleed = Boolean(spec.sidebarBleed && isTwoCol);
  const hasSidebarBox =
    !sidebarBleed &&
    (spec.sidebarStyle === 'tinted' ||
      spec.sidebarStyle === 'solid-primary' ||
      spec.sidebarStyle === 'solid-dark');
  const sidebarInnerWidthPt =
    sideOuterWidthPt -
    (hasSidebarBox ? 22 : 0) -
    (spec.sidebarStyle === 'bordered' ? 12 : 0);

  const sections = buildResumePdfSections({
    content: cv.content,
    spec,
    skillStyleOverride: design?.skillStyle,
    isTwoCol,
    mainWidthPt: isTwoCol ? mainWidthPt : fullContentWidthPt,
    sidebarInnerWidthPt,
    sidebarKeys,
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
    .filter((k) => !sidebarKeys.has(k))
    .map((k) => <React.Fragment key={k}>{sections[k]}</React.Fragment>);

  const sideChildren = orderedKeys
    .filter((k) => sidebarKeys.has(k))
    .map((k) => <React.Fragment key={k}>{sections[k]}</React.Fragment>);

  // A run of Chinese, Japanese or Korean counts as one word when the engine sizes a row, and would
  // push the main column off the paper. Fixed columns make it break the lines instead. Other CVs
  // keep the widths they have always had: there a slightly long e-mail address just widens its column.
  const { experience, education, volunteer, projects } = shownEntries(cv.content);
  const names = [
    ...experience.flatMap(({ position, company }) => [position, company]),
    ...education.flatMap(({ degree, institution }) => [degree, institution]),
    ...volunteer.flatMap(({ position, organization }) => [position, organization]),
    ...projects.map(({ name }) => name),
  ];
  const hasFixedColumns =
    isTwoCol && (hasWideText(JSON.stringify([cv.content, design?.sectionTitles])) || names.some(hasLongRun));
  const columnWidth = (widthPt: number, widthPct: number) =>
    hasFixedColumns ? { flex: widthPt, maxWidth: widthPt } : { width: `${widthPct}%` };

  const renderMainHeader = spec.headerPlacement === 'main-only' && isTwoCol;
  const renderSidebarHeader = spec.headerPlacement === 'sidebar-only' && isTwoCol;
  const renderFullWidthHeader = !isTwoCol || spec.headerPlacement === 'full-width';

  // Only an image reaches the paper: the engine draws nothing for the `backgroundColor` of a page.
  const pageBackgroundImage = sidebarBleed
    ? encodeStripePng({
        pageWidthPt,
        ...computeSidebarStripe({
          pageWidthPt,
          marginPt,
          sidebarWidthPct: spec.sidebarWidthPct,
          gapPt: twoColGapPt,
          side: sidebarRight ? 'right' : 'left',
        }),
        stripeHex: palette.sidebarBg || palette.pageBg,
        pageHex: palette.pageBg,
      })
    : spec.isDarkPaper
      ? encodePlainPng(palette.pageBg)
      : undefined;

  const sidebarBorderStyle =
    spec.sidebarStyle === 'bordered'
      ? sidebarRight
        ? { borderLeftWidth: 1, borderColor: palette.secRule, paddingLeft: 12 }
        : { borderRightWidth: 1, borderColor: palette.secRule, paddingRight: 12 }
      : {};

  const isPhotoHeader = isPhotoHeaderStyle(spec.headerStyle);
  const topMarginPt = spec.pageTopBarWidth ? Math.max(marginPt, 32) : marginPt;
  const headerCv =
    showsPlaceholders && !personalInfo.fullName.trim()
      ? { ...cv, content: { ...cv.content, personalInfo: { ...personalInfo, fullName: docLabels.namePlaceholder } } }
      : cv;
  const photoHeaderBase = {
    cv: headerCv,
    spec,
    palette,
    contactItems: isPhotoHeader ? buildContactItems(cv.content, effectiveLabels, 'photo') : [],
    baseFs,
    fontCategory,
  };
  const photoTopHeader = isPhotoHeader
    ? buildPhotoResumeHeader({
        ...photoHeaderBase,
        part: 'top',
        availableWidthPt: fullContentWidthPt,
        bleed: { top: topMarginPt, left: marginPt, right: marginPt },
      })
    : null;
  const photoSideHeader =
    isPhotoHeader && isTwoCol
      ? buildPhotoResumeHeader({
          ...photoHeaderBase,
          part: 'sidebar',
          availableWidthPt: sidebarInnerWidthPt,
          bleed: {
            top: photoTopHeader ? 0 : topMarginPt,
            left: sidebarRight ? twoColGapPt / 2 : marginPt,
            right: sidebarRight ? marginPt : twoColGapPt / 2,
          },
        })
      : null;
  const photoMainHeader =
    isPhotoHeader && isTwoCol
      ? buildPhotoResumeHeader({
          ...photoHeaderBase,
          part: 'main',
          availableWidthPt: mainWidthPt,
          bleed: { top: 0, left: 0, right: 0 },
        })
      : null;

  const mainColumn = (
    <View style={columnWidth(mainWidthPt, 100 - spec.sidebarWidthPct)}>
      {isPhotoHeader ? photoMainHeader : null}
      {!isPhotoHeader && renderMainHeader
        ? buildResumeHeader({
            cv: headerCv,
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
        ...columnWidth(sideOuterWidthPt, spec.sidebarWidthPct),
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
      {isPhotoHeader ? photoSideHeader : null}
      {!isPhotoHeader && renderSidebarHeader
        ? buildResumeHeader({
            cv: headerCv,
            spec,
            palette,
            contacts,
            baseFs,
            fontCategory,
            isSidebar: true,
            breakLongContacts: hasFixedColumns,
            availableWidthPt: sidebarInnerWidthPt,
          })
        : null}
      {sideChildren}
    </View>
  );

  return (
    <Document
      lang={docLang}
      title={personalInfo.fullName || 'Resume'}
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
          top: topMarginPt,
          right: marginPt,
          bottom: marginPt + 14,
          left: marginPt,
        }}
        style={pageBackgroundImage ? undefined : { backgroundColor: palette.pageBg }}
        backgroundImage={pageBackgroundImage}
        backgroundSize={pageBackgroundImage ? 'fill' : undefined}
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

        {isPhotoHeader ? photoTopHeader : null}
        {!isPhotoHeader && renderFullWidthHeader
          ? buildResumeHeader({
              cv: headerCv,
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
          <View style={{ flexDirection: 'row', gap: twoColGapPt, alignItems: 'flex-start' }}>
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
            // A rule would cut across a full-height sidebar; keep the number off its colour.
            borderTopWidth: sidebarBleed ? 0 : 0.6,
            borderColor: palette.chromeRule,
            flexDirection: 'row',
            justifyContent: sidebarBleed && sidebarRight ? 'flex-start' : 'flex-end',
          }}
        >
          <Text style={{ fontSize: 8.5, fontStyle: 'italic', color: palette.chromeInk }}>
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
  options?: { activeHighlight?: ActivePdfHighlight | null; showsPlaceholders?: boolean; signal?: AbortSignal }
): Promise<{ blob: Blob; pageMap: PageMap }> {
  const { activeHighlight = null, showsPlaceholders = false } = options ?? {};
  const key = JSON.stringify({
    templateId: cv.templateId,
    designConfig: cv.designConfig,
    content: cv.content,
    labels,
    activeHighlight,
    showsPlaceholders,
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
  const { fontFamily, fonts } = combinedPdfFonts(fontCat, cjkPack);

  const result = await renderElementToPdfWithPageMap(
    buildResumeFormeDocument({
      cv,
      docLang,
      fontCategory: fontCat,
      fontFamily,
      fonts,
      labels,
      activeHighlight,
      showsPlaceholders,
    }),
    {
      embedData: pdfAttachment(cv, docLang),
      signal: options?.signal,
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
