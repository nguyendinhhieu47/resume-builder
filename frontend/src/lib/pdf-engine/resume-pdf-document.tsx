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
import { resolveEffectiveSectionOrder } from '@/lib/resume-presets';
import {
  detectCjkFontPack,
  renderElementToPdfWithPageMap,
  combinedPdfFonts,
  type PdfFontCategory,
} from './forme-client';
import { getDocumentPdfLabels } from './pdf-labels';
import { shownEntries } from '../cv-entries';
import { shownAddress } from '../link-targets';
import { type PageMap } from './page-map';
import { buildContactItems } from './contact-items';
import { estimatePdfTextWidthPt, hasLongRun, hasWideText } from './contact-layout';
import { buildResumeHeader } from './pdf-headers';
import { buildPhotoResumeHeader } from './pdf-headers-photo';
import { buildResumePdfSections, type ActivePdfHighlight } from './pdf-sections';
import {
  defaultFontCategoryForTemplate,
  resolvePdfPalette,
  type ResumePdfLabels,
} from './pdf-theme';
import { PAGE_NUMBER_STYLE, fitPages, pageFoot, type Look } from './fit-pages';
import { pdfAttachment } from './shown-cv';
import { computeSidebarStripe, encodePlainPng, encodeStripePng } from './sidebar-stripe';
import { spacingOf } from './spacing';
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
  /** From `fitPages`. */
  look?: Look;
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
  look = { showsPageNumbers: true, isTight: false },
}: ResumeFormeTreeProps): React.ReactElement {
  const tpl = cv.templateId || 'harvard-ats-clean';
  const design = cv.designConfig;
  const spec = getTemplateSpec(tpl);
  const spacing = spacingOf(spec, look.isTight);
  const palette = resolvePdfPalette(tpl, design?.primaryColor);

  const isTwoCol = spec.columns === 2;
  const sidebarRight = design?.sidebarPosition
    ? design.sidebarPosition === 'right'
    : spec.defaultSidebarSide === 'right';

  const paperSize = design?.paperSize === 'letter' ? 'Letter' : 'A4';
  const pageWidthPt = paperSize === 'Letter' ? 612 : 595.28;
  const marginMm = design?.marginMm ?? spec.defaultMarginMm;
  const marginPt = Math.round(marginMm * 2.83465);
  const foot = pageFoot(marginPt, spec.sectionDecoration === 'card');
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
  const effectiveLabels: ResumePdfLabels = { ...docLabels, ...labels, docLang };
  const pagePattern = effectiveLabels.pagePattern || 'Page {page} of {total}';
  const contacts = buildContactItems(cv.content, effectiveLabels, 'legacy');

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
    spacing,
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
  // push the main column off the paper. Fixed columns make it break the lines instead. So does a
  // contact that is wider than the side column it stands in. Other CVs keep the widths they have always had.
  const { experience, education, volunteer, projects } = shownEntries(cv.content);
  const names = [
    ...experience.flatMap(({ position, company }) => [position, company]),
    ...education.flatMap(({ degree, institution }) => [degree, institution]),
    ...volunteer.flatMap(({ position, organization }) => [position, organization]),
    ...projects.map(({ name }) => name),
  ];
  const renderMainHeader = spec.headerPlacement === 'main-only' && isTwoCol;
  const renderSidebarHeader = spec.headerPlacement === 'sidebar-only' && isTwoCol;
  const renderFullWidthHeader = !isTwoCol || spec.headerPlacement === 'full-width';

  const hasWideContact =
    renderSidebarHeader &&
    contacts.some(({ value }) => estimatePdfTextWidthPt(shownAddress(value), 8.8, fontCategory) > sidebarInnerWidthPt);
  const hasFixedColumns =
    isTwoCol &&
    (hasWideText(JSON.stringify([cv.content, design?.sectionTitles])) || names.some(hasLongRun) || hasWideContact);
  const columnWidth = (widthPt: number, widthPct: number) =>
    hasFixedColumns ? { flex: widthPt, maxWidth: widthPt } : { width: `${widthPct}%` };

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

  // Beside a coloured box the headings of both columns start at one height. The box has its padding
  // from the space above its first heading, unless its first thing is the header of the CV.
  const boxPaddingPt = 11;
  const columnTopPt =
    hasSidebarBox && !isPhotoHeader && !renderSidebarHeader && !renderMainHeader
      ? Math.max(0, boxPaddingPt - spacing.section)
      : undefined;

  const mainColumn = (
    <View style={{ ...columnWidth(mainWidthPt, 100 - spec.sidebarWidthPct), paddingTop: columnTopPt ?? 0 }}>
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
              padding: boxPaddingPt,
              paddingTop: columnTopPt ?? boxPaddingPt,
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
          bottom: foot.marginBottom,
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

        {/* Before the text: what comes last is only on the last page. */}
        <Fixed
          position="footer"
          style={{
            paddingTop: foot.paddingTop,
            // The engine takes Chinese, Japanese and Korean words for narrower than they are here.
            paddingRight: hasWideText(pagePattern) ? 5 : 0,
            flexDirection: 'row',
            // Off the colour of a full-height sidebar.
            justifyContent: sidebarBleed && sidebarRight ? 'flex-start' : 'flex-end',
          }}
        >
          <Text
            style={{
              fontSize: PAGE_NUMBER_STYLE.fontSize,
              lineHeight: PAGE_NUMBER_STYLE.lineHeight,
              fontStyle: 'italic',
              color: palette.chromeInk,
            }}
          >
            {look.showsPageNumbers
              ? pagePattern
                  .replace('{page}', '{{pageNumber}}')
                  .replace('{total}', '{{totalPages}}')
              : ' '}
          </Text>
        </Fixed>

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

  const result = await fitPages(
    (look) =>
      renderElementToPdfWithPageMap(
        buildResumeFormeDocument({
          cv,
          docLang,
          fontCategory: fontCat,
          fontFamily,
          fonts,
          labels,
          activeHighlight,
          showsPlaceholders,
          look,
        }),
        {
          embedData: pdfAttachment(cv, docLang),
          signal: options?.signal,
        }
      ),
    ({ use }) => use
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
