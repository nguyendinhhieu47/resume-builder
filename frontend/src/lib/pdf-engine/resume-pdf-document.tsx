/**
 * @file resume-pdf-document.tsx
 * @description Single Source of Truth Resume PDF Document rendered 100% on the Frontend
 * via `@formepdf/react` + `@formepdf/core` WASM.
 */

import React from 'react';
import { Document, Page, View, Text, Fixed } from '@formepdf/react';
import type { FontRegistration } from '@formepdf/react';
import type { CvDetail } from '@/contracts/cv.contract';
import { getFormeFontPack, renderElementToPdfBlob, type PdfFontCategory } from './forme-client';
import {
  defaultFontCategoryForTemplate,
  resolvePdfPalette,
  type ResumePdfLabels,
} from './pdf-theme';
import { buildResumePdfSections } from './pdf-sections';

export type { ResumePdfLabels } from './pdf-theme';

interface ResumeFormeTreeProps {
  cv: CvDetail;
  fontFamily: string;
  fonts: FontRegistration[];
  labels: ResumePdfLabels;
}

function ResumeFormeTree({ cv, fontFamily, fonts, labels }: ResumeFormeTreeProps) {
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

  const visibleProfiles = (cv.content.profiles || []).filter(
    (p) => !p.hidden && (p.url || p.username || p.network)
  );
  const contacts = [
    personalInfo.email,
    personalInfo.phone,
    personalInfo.location,
    personalInfo.linkedin,
    personalInfo.github,
    personalInfo.website,
    ...visibleProfiles.map((p) =>
      p.username && p.network ? `${p.network}: @${p.username}` : p.url || p.network
    ),
  ].filter(Boolean) as string[];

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
      {sections.SummarySection}
      {sections.ExperienceSection}
      {sections.EducationSection}
      {sections.ProjectsSection}
      {sections.VolunteerSection}
      {sections.ReferencesSection}
    </View>
  );

  const sideColumn = (
    <View style={{ width: '33%' }}>
      {sections.SkillsSection}
      {sections.CertsSection}
      {sections.AwardsSection}
      {sections.InterestsSection}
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

          {contacts.length > 0 ? (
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
          ) : null}
        </View>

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
            {sections.SummarySection}
            {sections.ExperienceSection}
            {sections.EducationSection}
            {sections.SkillsSection}
            {sections.ProjectsSection}
            {sections.CertsSection}
            {sections.AwardsSection}
            {sections.VolunteerSection}
            {sections.InterestsSection}
            {sections.ReferencesSection}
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
let lastCachedBlob: Blob | null = null;

export async function generateResumePdfBlob(
  cv: CvDetail,
  labels: ResumePdfLabels = {}
): Promise<Blob> {
  const key = JSON.stringify({
    templateId: cv.templateId,
    designConfig: cv.designConfig,
    content: cv.content,
    labels,
  });
  if (key === lastCacheKey && lastCachedBlob) {
    return lastCachedBlob;
  }

  const fontCat: PdfFontCategory =
    cv.designConfig?.fontFamily || defaultFontCategoryForTemplate(cv.templateId);
  const { family, fonts } = await getFormeFontPack(fontCat);

  const blob = await renderElementToPdfBlob(
    <ResumeFormeTree cv={cv} fontFamily={family} fonts={fonts} labels={labels} />
  );
  lastCacheKey = key;
  lastCachedBlob = blob;
  return blob;
}
