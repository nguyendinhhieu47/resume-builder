/**
 * @file resume-pdf-document.tsx
 * @description Single Source of Truth Resume PDF Document rendered 100% on the Frontend
 * via `@formepdf/react` + `@formepdf/core` WASM, honoring deduplicated contacts,
 * Industry Preset / custom section ordering, custom section headings, and semantic page-map tagging.
 */

import React from 'react';
import { Document, Page, View, Text, Fixed } from '@formepdf/react';
import type { FontRegistration } from '@formepdf/react';
import type { CvDetail, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import {
  buildUniqueHeaderContacts,
  resolveEffectiveSectionOrder,
} from '@/lib/resume-presets';
import {
  getFormeFontPack,
  renderElementToPdfWithPageMap,
  type PdfFontCategory,
} from './forme-client';
import { pdfNodeKeys, tagPdfNode, type PageMap } from './page-map';
import {
  defaultFontCategoryForTemplate,
  resolvePdfPalette,
  type ResumePdfLabels,
} from './pdf-theme';
import { buildResumePdfSections } from './pdf-sections';

export type { ResumePdfLabels } from './pdf-theme';
export type { PageMap, PageMapNode, PageMapTarget } from './page-map';

const TWO_COL_SIDEBAR_KEYS = new Set<ResumeSectionOrderKey>([
  'skills',
  'languages',
  'certifications',
  'awards',
  'interests',
]);

interface ResumeFormeTreeProps {
  cv: CvDetail;
  fontFamily: string;
  fonts: FontRegistration[];
  labels: ResumePdfLabels;
}

/**
 * Plain function returning concrete `<Document>` React elements directly (not a JSX wrapper
 * component) so `collectFormeSourceMap` walks the exact element references seen by `serialize()`.
 */
function buildResumeFormeDocument({
  cv,
  fontFamily,
  fonts,
  labels,
}: ResumeFormeTreeProps): React.ReactElement {
  const tpl = cv.templateId || 'harvard-ats-clean';
  const design = cv.designConfig;
  const palette = resolvePdfPalette(tpl, design?.primaryColor);
  const isTwoCol = tpl === 'modern-split' || tpl === 'corporate-clean';
  const sidebarRight = design?.sidebarPosition === 'right';
  const centerHeader =
    tpl === 'harvard-ats-clean' || tpl === 'executive-serif' || tpl === 'editorial-kicker';

  const paperSize = design?.paperSize === 'letter' ? 'Letter' : 'A4';
  const marginMm = design?.marginMm ?? (tpl === 'compact-dense' ? 12 : 16);
  const marginPt = Math.round(marginMm * 2.83465);

  const baseFs = design?.fontSize ?? (tpl === 'compact-dense' ? 9.5 : 10.5);
  const subFs = baseFs - 1;
  const sumFs = baseFs - 0.5;
  const secFs = baseFs + 0.5;
  const lineH = tpl === 'compact-dense' ? 1.28 : 1.38;

  const { personalInfo } = cv.content;
  const tplDisplayName = labels.templateName || tpl;

  const contacts = buildUniqueHeaderContacts(cv.content);
  const orderedKeys = resolveEffectiveSectionOrder(design);

  const sections = buildResumePdfSections({
    content: cv.content,
    tpl,
    isTwoCol,
    baseFs,
    subFs,
    sumFs,
    secFs,
    lineH,
    palette,
    labels,
  });

  const rawName = personalInfo.fullName || 'YOUR FULL NAME';
  const displayName =
    tpl === 'editorial-kicker'
      ? rawName
      : tpl === 'terminal-noir'
        ? `> ${rawName.toUpperCase()}`
        : rawName.toUpperCase();

  const mainColumn = (
    <View style={{ width: '67%' }}>
      {orderedKeys
        .filter((k) => !TWO_COL_SIDEBAR_KEYS.has(k))
        .map((k) => (
          <React.Fragment key={k}>{sections[k]}</React.Fragment>
        ))}
    </View>
  );

  const sideColumn = (
    <View style={{ width: '33%' }}>
      {orderedKeys
        .filter((k) => TWO_COL_SIDEBAR_KEYS.has(k))
        .map((k) => (
          <React.Fragment key={k}>{sections[k]}</React.Fragment>
        ))}
    </View>
  );

  return (
    <Document
      title={personalInfo.fullName || cv.title || 'Resume'}
      author={personalInfo.fullName || 'Candidate'}
      creator="EzCV by Kassa"
      tagged
      fonts={fonts}
      style={{
        fontFamily,
        fontSize: baseFs,
        color: palette.bodyInk,
        lineHeight: lineH,
      }}
    >
      <Page
        size={paperSize}
        margin={{
          top: marginPt,
          right: marginPt,
          bottom: marginPt + 14,
          left: marginPt,
        }}
        style={{ backgroundColor: palette.pageBg }}
      >
        {/* Header */}
        {tagPdfNode(
          pdfNodeKeys.header(),
          <View
            style={{
              paddingBottom: 9,
              marginBottom: 8,
              borderBottomWidth: tpl === 'executive-serif' ? 1.8 : 1.3,
              borderColor: palette.hdrRule,
              alignItems: centerHeader ? 'center' : 'flex-start',
            }}
          >
            <Text
              style={{
                fontSize: tpl === 'editorial-kicker' ? 23 : 19,
                fontWeight: 'bold',
                fontStyle: tpl === 'editorial-kicker' ? 'italic' : 'normal',
                letterSpacing: tpl === 'executive-serif' ? 1.2 : 0.3,
                color: palette.nameInk,
                textAlign: centerHeader ? 'center' : 'left',
              }}
            >
              {displayName}
            </Text>

            {personalInfo.title ? (
              <Text
                style={{
                  fontSize: baseFs + 0.5,
                  fontWeight: 'bold',
                  color: palette.bodyInk,
                  marginTop: 3,
                  textAlign: centerHeader ? 'center' : 'left',
                }}
              >
                {personalInfo.title}
              </Text>
            ) : null}

            {contacts.length > 0
              ? tagPdfNode(
                  pdfNodeKeys.section('profiles'),
                  <Text
                    style={{
                      fontSize: 9,
                      color: palette.contactInk,
                      marginTop: 4,
                      textAlign: centerHeader ? 'center' : 'left',
                    }}
                  >
                    {contacts.join('  •  ')}
                  </Text>
                )
              : null}
          </View>
        )}

        {/* Body */}
        {isTwoCol ? (
          <View style={{ flexDirection: 'row', gap: 16 }}>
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

        {/* Fixed Running Footer */}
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
            {personalInfo.fullName || 'Candidate'} — {labels.confidentialResume || 'Confidential Resume'}
          </Text>
          <Text style={{ fontSize: 8.5, fontStyle: 'italic', color: palette.chromeInk }}>
            {tplDisplayName} · Page {'{{pageNumber}}'} of {'{{totalPages}}'}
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
  labels: ResumePdfLabels = {}
): Promise<{ blob: Blob; pageMap: PageMap }> {
  const key = JSON.stringify({
    templateId: cv.templateId,
    designConfig: cv.designConfig,
    content: cv.content,
    labels,
  });
  if (key === lastCacheKey && lastCachedResult) {
    return lastCachedResult;
  }

  const fontCat: PdfFontCategory =
    cv.designConfig?.fontFamily || defaultFontCategoryForTemplate(cv.templateId);
  const { family, fonts } = await getFormeFontPack(fontCat);

  const result = await renderElementToPdfWithPageMap(
    buildResumeFormeDocument({ cv, fontFamily: family, fonts, labels })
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
