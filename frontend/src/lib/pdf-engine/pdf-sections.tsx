import React from 'react';
import { View, Text } from '@formepdf/react';
import type { CvContent, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import { periodText, printedDate, saidOf, shownEntries } from '../cv-entries';
import { mailHref, shownAddress, telHref, webHref } from '../link-targets';
import type { PdfFontCategory } from './forme-client';
import { pdfFieldKeys, pdfNodeKeys, tagPdfField, tagPdfNode } from './page-map';
import { hasLongRun, hasWideText, keepContactItemTogether, lineRoom } from './contact-layout';
import { TITLE_ROW, breakableText, entryWidthPt, fitsBeside, linkTo } from './pdf-address';
import { buildDetailLine } from './pdf-detail-line';
import {
  BulletRows,
  SectionHeading,
  renderSkillBar,
  renderSkillDots,
  renderSkillPills,
  renderTimelineEntry,
} from './pdf-primitives';
import { skillFill, visibleFill, visiblePillBg, type PdfPalette, type ResumePdfLabels } from './pdf-theme';
import {
  isLightHex,
  mixHex,
  resolveSkillLevel,
  type TemplateSkillStyle,
  type TemplateStyleSpec,
} from './template-specs';
import type { PageSpacing } from './spacing';
import { ensureContrast, readableInk } from './template-colors';

export interface ActivePdfHighlight {
  sectionId: string;
  itemId: string;
  index: number;
}

export interface BuildPdfSectionsInput {
  content: CvContent;
  spec: TemplateStyleSpec;
  spacing: PageSpacing;
  skillStyleOverride?: TemplateSkillStyle;
  isTwoCol: boolean;
  /** Room for text in the main or only column, and in the side column. */
  mainWidthPt: number;
  sidebarInnerWidthPt: number;
  sidebarKeys: Set<ResumeSectionOrderKey>;
  sectionIndexMap: Map<ResumeSectionOrderKey, number>;
  baseFs: number;
  subFs: number;
  sumFs: number;
  secFs: number;
  lineH: number;
  fontCategory: PdfFontCategory;
  palette: PdfPalette;
  labels: ResumePdfLabels;
  activeHighlight?: ActivePdfHighlight | null;
}

const FLUENCY_DISPLAY: Record<string, string> = {
  native: 'Native',
  fluent: 'Fluent',
  professional: 'Professional Working',
  intermediate: 'Intermediate',
  elementary: 'Elementary',
};

interface ResolvedSectionTheme {
  bodyInk: string;
  subInk: string;
  secTitleInk: string;
  /** The accent as a band, a bar or a dot in a heading. */
  headingFill: string;
  secRule: string;
  pillBg: string;
  pillInk: string;
  barFill: string;
  barTrack: string;
  bgColor: string;
}

function resolveSectionTheme(
  key: ResumeSectionOrderKey,
  spec: TemplateStyleSpec,
  palette: PdfPalette,
  sidebarKeys: Set<ResumeSectionOrderKey>
): ResolvedSectionTheme {
  const inSidebar =
    spec.columns === 2 &&
    sidebarKeys.has(key) &&
    spec.sidebarStyle !== 'none' &&
    spec.sidebarStyle !== 'plain';

  if (!inSidebar) {
    const barTrack = spec.isDarkPaper
      ? mixHex(palette.pageBg, '#ffffff', 0.82)
      : mixHex(palette.pageBg, '#09090b', 0.9);
    return {
      bodyInk: palette.bodyInk,
      subInk: palette.subInk,
      secTitleInk: palette.secTitleInk,
      headingFill: visibleFill(palette.accentFill, palette.secTitleInk, palette.pageBg),
      secRule: palette.secRule,
      pillBg: palette.pillBg,
      pillInk: palette.pillInk,
      barFill: palette.hasOwnAccent
        ? skillFill(palette.accentFill, palette.secTitleInk, palette.pageBg, barTrack)
        : palette.secTitleInk,
      barTrack,
      bgColor: palette.pageBg,
    };
  }

  const sBg = palette.sidebarBg || palette.pageBg;
  const sInk = palette.sidebarInk || palette.bodyInk;
  const sSub = palette.sidebarSubInk || palette.subInk;
  const isSolid = spec.sidebarStyle === 'solid-primary' || spec.sidebarStyle === 'solid-dark';

  if (spec.sidebarStyle === 'solid-primary') {
    const lightBg = isLightHex(sBg);
    const pillBg = lightBg ? mixHex(sBg, '#09090b', 0.86) : mixHex(sBg, '#ffffff', 0.78);
    return {
      bodyInk: sInk,
      subInk: sSub,
      secTitleInk: sInk,
      headingFill: sInk,
      secRule: palette.sidebarRule || sSub,
      pillBg,
      pillInk: readableInk(pillBg, sInk, '#111827'),
      barFill: sInk,
      barTrack: lightBg ? mixHex(sBg, '#09090b', 0.82) : mixHex(sBg, '#ffffff', 0.72),
      bgColor: sBg,
    };
  }

  const darkSidebar = spec.sidebarStyle === 'solid-dark' || spec.isDarkPaper;
  const titleInk = palette.sidebarTitleInk;
  const barTrack = darkSidebar ? mixHex(sBg, '#ffffff', 0.82) : mixHex(sBg, '#09090b', 0.88);
  const pillBg = isSolid ? palette.accentSoft : visiblePillBg(palette.pillBg, sBg);
  return {
    bodyInk: sInk,
    subInk: sSub,
    secTitleInk: titleInk,
    headingFill: palette.hasOwnAccent ? visibleFill(palette.accentFill, titleInk, sBg) : titleInk,
    secRule: palette.secRule,
    pillBg,
    pillInk: isSolid ? readableInk(pillBg, sInk, '#111827') : palette.pillInk,
    barFill: palette.hasOwnAccent ? skillFill(palette.accentFill, titleInk, sBg, barTrack) : titleInk,
    barTrack,
    bgColor: sBg,
  };
}

/**
 * The first text of a row wraps only when it gets the free room, in Chinese, Japanese and Korean
 * and where it has no spaces.
 */
function rowShare(value: string | undefined): { flex?: number } {
  return value && (hasWideText(value) || hasLongRun(value)) ? { flex: 1 } : {};
}

/** The lines of such a text are full: without this they touch the text beside them. */
function rowGap(value: string | undefined): { gap?: number } {
  return hasLongRun(value) ? { gap: 8 } : {};
}

interface SectionFlow {
  lead: React.ReactNode;
  rest?: React.ReactNode[];
}

interface BuildEntryFragmentsInput {
  sectionKey: ResumeSectionOrderKey;
  itemId?: string;
  keySuffix: string | number;
  header: React.ReactNode;
  highlights?: string[];
  subFs: number;
  lineH: number;
  bodyInk: string;
  bgColor: string;
  fontCategory: PdfFontCategory;
  activeHighlightIndex?: number;
  marginBottom: number;
  useTimeline: boolean;
  timelineAccent: string;
}

function buildEntryFragments({
  sectionKey,
  itemId,
  keySuffix,
  header,
  highlights,
  subFs,
  lineH,
  bodyInk,
  bgColor,
  fontCategory,
  activeHighlightIndex,
  marginBottom,
  useTimeline,
  timelineAccent,
}: BuildEntryFragmentsInput): React.ReactElement[] {
  const indexedHighlights = (highlights || [])
    .map((text, origIndex) => ({ text, origIndex }))
    .filter(
      ({ text, origIndex }) =>
        (text && text.trim().length > 0) || origIndex === activeHighlightIndex
    );
  const resolvedItemId = itemId ?? String(keySuffix);
  const itemKey = pdfNodeKeys.item(sectionKey, resolvedItemId);

  if (indexedHighlights.length <= 4) {
    const card = (
      <View
        key={keySuffix}
        wrap={false}
        style={{ marginBottom: useTimeline ? 0 : marginBottom }}
      >
        {header}
        {BulletRows({
          indexedItems: indexedHighlights,
          subFs,
          lineH,
          bodyInk,
          sectionKey,
          itemId: resolvedItemId,
          fontCategory,
          bgColor,
        })}
      </View>
    );

    return [
      tagPdfNode(
        itemKey,
        useTimeline
          ? renderTimelineEntry({
              children: card,
              accent: timelineAccent,
              marginBottom,
              wrap: false,
            })
          : card
      ),
    ];
  }

  const leadCard = (
    <View key={`${keySuffix}-lead`} wrap={false} style={{ marginBottom: 0 }}>
      {header}
      {BulletRows({
        indexedItems: indexedHighlights.slice(0, 2),
        subFs,
        lineH,
        bodyInk,
        sectionKey,
        itemId: resolvedItemId,
        fontCategory,
        bgColor,
      })}
    </View>
  );

  const tailRows = (indexedItems: typeof indexedHighlights) =>
    BulletRows({
      indexedItems,
      subFs,
      lineH,
      bodyInk,
      marginTop: 2,
      sectionKey,
      itemId: resolvedItemId,
      fontCategory,
      bgColor,
    });
  // The engine loses its place when a row breaks over two pages and prints what follows on top of
  // it. On a timeline every bullet therefore has a row of its own; the pieces of the line meet.
  const tailCard = (
    <View key={`${keySuffix}-tail`} style={{ marginBottom }}>
      {useTimeline
        ? indexedHighlights.slice(2).map((item) => (
            <React.Fragment key={item.origIndex}>
              {renderTimelineEntry({
                children: <View>{tailRows([item])}</View>,
                accent: timelineAccent,
                marginBottom: 0,
                wrap: false,
                continuation: true,
              })}
            </React.Fragment>
          ))
        : tailRows(indexedHighlights.slice(2))}
    </View>
  );

  return [
    tagPdfNode(
      itemKey,
      useTimeline
        ? renderTimelineEntry({
            children: leadCard,
            accent: timelineAccent,
            marginBottom: 0,
            wrap: false,
          })
        : leadCard
    ),
    tagPdfNode(itemKey, tailCard),
  ];
}

export function buildResumePdfSections({
  content,
  spec,
  spacing,
  skillStyleOverride,
  isTwoCol,
  mainWidthPt,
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
  labels,
  activeHighlight,
}: BuildPdfSectionsInput): Record<ResumeSectionOrderKey, React.ReactNode> {
  const tpl = spec.id;
  const { personalInfo } = content;
  const presentLabel = labels.present || 'Present';
  const techPrefix = labels.technologies || 'Tools & Tags:';

  const activeHighlightFor = (sectionId: string, itemId: string): number | undefined =>
    activeHighlight && activeHighlight.sectionId === sectionId && activeHighlight.itemId === itemId
      ? activeHighlight.index
      : undefined;

  const entries = shownEntries(content);
  const visibleExp = entries.experience;
  const visibleEdu = entries.education;
  const visibleSkills = entries.skills.map((skill) => ({
    skill,
    entryId: skill.id ?? `skill-${content.skills.indexOf(skill)}`,
  }));
  const visibleProjects = entries.projects;
  const visibleLangs = entries.languages;
  const visibleCerts = entries.certifications;
  const visibleAwards = entries.awards;
  const visibleVolunteer = entries.volunteer;
  const visibleInterests = entries.interests;
  const visibleRefs = entries.references;

  const wrapSection = (
    key: ResumeSectionOrderKey,
    title: string,
    flow: SectionFlow,
    tagTitle = true
  ): React.ReactElement => {
    const theme = resolveSectionTheme(key, spec, palette, sidebarKeys);
    const inSidebar = isTwoCol && sidebarKeys.has(key);
    const restNodes = (flow.rest || []).filter((node) => node != null);
    const hasRest = restNodes.length > 0;
    const titleFieldKey = tagTitle ? pdfFieldKeys.sectionTitle(key) : undefined;

    if (spec.layoutMode === 'labeled-rows') {
      const rowStyle = {
        flexDirection: 'row' as const,
        gap: 12,
        borderTopWidth: 0.9,
        borderColor: theme.secRule,
        paddingTop: 6,
        marginTop: 7,
      };
      // Exact widths: the engine measures a heading that wraps in the width given here, and in a
      // column that has to shrink for the gap it would reserve a line too few.
      const labelWidthPt = (mainWidthPt - rowStyle.gap) * 0.25;
      const contentWidthPt = (mainWidthPt - rowStyle.gap) * 0.75;
      const labelFs = Math.max(8, secFs - 1.5);
      const rawLabel = (
        <Text
          style={{
            fontSize: labelFs,
            fontWeight: 'bold',
            color: theme.secTitleInk,
            letterSpacing: 0.6,
          }}
        >
          {title.toUpperCase()}
        </Text>
      );
      const labelCol = (
        <View style={{ width: labelWidthPt }}>
          {titleFieldKey
            ? tagPdfField(
                titleFieldKey,
                {
                  fontCategory,
                  fontSizePt: labelFs,
                  fontWeight: 'bold',
                  color: theme.secTitleInk,
                  bgColor: theme.bgColor,
                  letterSpacingPt: 0.6,
                  uppercase: true,
                  editorKind: 'inline',
                },
                rawLabel
              )
            : rawLabel}
        </View>
      );

      if (!hasRest) {
        return (
          <View wrap={false} style={rowStyle}>
            {labelCol}
            <View style={{ width: contentWidthPt }}>{flow.lead}</View>
          </View>
        );
      }

      return (
        <View>
          <View wrap={false} style={rowStyle}>
            {labelCol}
            <View style={{ width: contentWidthPt }}>{flow.lead}</View>
          </View>
          {/* Indented to the second column of the row above, but not a row: a row that breaks over
              two pages prints what follows on top of it. */}
          <View style={{ paddingLeft: labelWidthPt + rowStyle.gap }}>{restNodes}</View>
        </View>
      );
    }

    const heading = SectionHeading({
      title,
      tpl,
      isTwoCol,
      secFs,
      secRule: theme.secRule,
      secTitleInk: theme.secTitleInk,
      headingFill: theme.headingFill,
      headingStyle: spec.headingStyle,
      sectionIndex: sectionIndexMap.get(key) ?? 1,
      accentSoft: palette.accentSoft,
      pillBg: theme.pillBg,
      pillInk: theme.pillInk,
      spacing,
      insideGrid: spec.layoutMode === 'ruled-grid',
      insideCard: spec.sectionDecoration === 'card',
      fieldKey: titleFieldKey,
      fontCategory,
      bgColor: theme.bgColor,
      secondAccent: spec.secondAccent,
    });

    if (spec.layoutMode === 'ruled-grid') {
      if (!hasRest) {
        return (
          <View wrap={false}>
            {heading}
            <View
              style={{
                borderWidth: 0.75,
                borderColor: theme.secRule,
                padding: 6,
              }}
            >
              {flow.lead}
            </View>
          </View>
        );
      }

      return (
        <View>
          <View wrap={false}>
            {heading}
            <View
              style={{
                borderTopWidth: 0.75,
                borderLeftWidth: 0.75,
                borderRightWidth: 0.75,
                borderColor: theme.secRule,
                paddingTop: 6,
                paddingHorizontal: 6,
              }}
            >
              {flow.lead}
            </View>
          </View>
          <View
            style={{
              borderBottomWidth: 0.75,
              borderLeftWidth: 0.75,
              borderRightWidth: 0.75,
              borderColor: theme.secRule,
              paddingBottom: 6,
              paddingHorizontal: 6,
            }}
          >
            {restNodes}
          </View>
        </View>
      );
    }

    if (spec.sectionDecoration === 'card' && !inSidebar) {
      const isBrutalist = tpl === 'brutalist-mono';
      return (
        <View
          wrap={!hasRest ? false : undefined}
          style={{
            borderWidth: isBrutalist ? 1.5 : 0.85,
            borderColor: theme.secRule,
            borderRadius: isBrutalist ? 0 : 4,
            padding: 8,
            marginTop: 7,
          }}
        >
          <View wrap={false}>
            {heading}
            {flow.lead}
          </View>
          {restNodes}
        </View>
      );
    }

    return (
      <View>
        <View wrap={false}>
          {heading}
          {flow.lead}
        </View>
        {restNodes}
      </View>
    );
  };

  const summaryTheme = resolveSectionTheme('summary', spec, palette, sidebarKeys);
  const renderNarrativeBlock = (
    title: string,
    text: string,
    fieldKind: 'summary' | 'objective'
  ): React.ReactElement => {
    const fieldKey = pdfFieldKeys.headerField(fieldKind);
    const tagNarrativeText = (el: React.ReactElement, bgColor: string, extra?: { fontSizePt?: number; fontStyle?: 'normal' | 'italic'; lineHeight?: number; textAlign?: 'left' }) =>
      tagPdfField(
        fieldKey,
        {
          fontCategory,
          fontSizePt: extra?.fontSizePt ?? sumFs,
          fontStyle: extra?.fontStyle ?? 'normal',
          color: summaryTheme.bodyInk,
          bgColor,
          lineHeight: extra?.lineHeight ?? lineH,
          textAlign: 'left',
          multiline: true,
          editorKind: 'inline',
        },
        el
      );

    if (spec.summaryStyle === 'standfirst') {
      return (
        <View
          wrap={text.length <= 700 ? false : undefined}
          style={{
            marginTop: 4,
            marginBottom: 8,
            paddingBottom: 7,
            borderBottomWidth: 0.6,
            borderColor: summaryTheme.secRule,
          }}
        >
          {tagNarrativeText(
            <Text
              style={{
                fontSize: baseFs + 1,
                fontStyle: 'italic',
                lineHeight: lineH + 0.08,
                color: summaryTheme.bodyInk,
              }}
            >
              {text}
            </Text>,
            summaryTheme.bgColor,
            {
              fontSizePt: baseFs + 1,
              fontStyle: 'italic',
              lineHeight: lineH + 0.08,
              textAlign: 'left',
            }
          )}
        </View>
      );
    }

    const paragraphs =
      text.length > 700
        ? text
            .split(/\n+/)
            .map((p) => p.trim())
            .filter(Boolean)
        : [text];
    const [leadParagraph, ...restParagraphs] = paragraphs.length > 0 ? paragraphs : [text];
    const hasRestParagraphs = restParagraphs.length > 0;
    const isSummary = fieldKind === 'summary';

    if (spec.summaryStyle === 'tinted-card') {
      if (!hasRestParagraphs) {
        return wrapSection(
          'summary',
          title,
          {
            lead: (
              <View
                style={{
                  backgroundColor: summaryTheme.pillBg,
                  paddingHorizontal: 9,
                  paddingVertical: 7,
                  borderRadius: 4,
                }}
              >
                {tagNarrativeText(
                  <Text
                    style={{
                      fontSize: sumFs,
                      lineHeight: lineH,
                      color: summaryTheme.bodyInk,
                      textAlign: 'left',
                    }}
                  >
                    {leadParagraph}
                  </Text>,
                  summaryTheme.pillBg
                )}
              </View>
            ),
          },
          isSummary
        );
      }

      return wrapSection(
        'summary',
        title,
        {
          lead: (
            <View
              style={{
                backgroundColor: summaryTheme.pillBg,
                paddingHorizontal: 9,
                paddingTop: 7,
                paddingBottom: 4,
                borderTopLeftRadius: 4,
                borderTopRightRadius: 4,
              }}
            >
              {tagNarrativeText(
                <Text
                  style={{
                    fontSize: sumFs,
                    lineHeight: lineH,
                    color: summaryTheme.bodyInk,
                    textAlign: 'left',
                  }}
                >
                  {leadParagraph}
                </Text>,
                summaryTheme.pillBg
              )}
            </View>
          ),
          rest: restParagraphs.map((p, idx) => (
            <View
              key={idx}
              style={{
                backgroundColor: summaryTheme.pillBg,
                paddingHorizontal: 9,
                paddingBottom: idx === restParagraphs.length - 1 ? 7 : 4,
                ...(idx === restParagraphs.length - 1
                  ? { borderBottomLeftRadius: 4, borderBottomRightRadius: 4 }
                  : {}),
              }}
            >
              {tagNarrativeText(
                <Text
                  style={{
                    fontSize: sumFs,
                    lineHeight: lineH,
                    color: summaryTheme.bodyInk,
                    textAlign: 'left',
                  }}
                >
                  {p}
                </Text>,
                summaryTheme.pillBg
              )}
            </View>
          )),
        },
        isSummary
      );
    }

    if (spec.summaryStyle === 'left-quote') {
      return wrapSection(
        'summary',
        title,
        {
          lead: (
            <View
              style={{
                borderLeftWidth: 2,
                borderColor: summaryTheme.secTitleInk,
                paddingLeft: 8,
              }}
            >
              {tagNarrativeText(
                <Text
                  style={{
                    fontSize: sumFs,
                    lineHeight: lineH,
                    color: summaryTheme.bodyInk,
                    textAlign: 'left',
                  }}
                >
                  {leadParagraph}
                </Text>,
                summaryTheme.bgColor
              )}
            </View>
          ),
          rest: restParagraphs.map((p, idx) => (
            <View
              key={idx}
              style={{
                borderLeftWidth: 2,
                borderColor: summaryTheme.secTitleInk,
                paddingLeft: 8,
                paddingTop: 4,
              }}
            >
              {tagNarrativeText(
                <Text
                  style={{
                    fontSize: sumFs,
                    lineHeight: lineH,
                    color: summaryTheme.bodyInk,
                    textAlign: 'left',
                  }}
                >
                  {p}
                </Text>,
                summaryTheme.bgColor
              )}
            </View>
          )),
        },
        isSummary
      );
    }

    return wrapSection(
      'summary',
      title,
      {
        lead: tagNarrativeText(
          <Text
            style={{
              fontSize: sumFs,
              lineHeight: lineH,
              color: summaryTheme.bodyInk,
              textAlign: 'left',
            }}
          >
            {leadParagraph}
          </Text>,
          summaryTheme.bgColor
        ),
        rest: restParagraphs.map((p, idx) =>
          tagNarrativeText(
            <Text
              key={idx}
              style={{
                fontSize: sumFs,
                lineHeight: lineH,
                color: summaryTheme.bodyInk,
                textAlign: 'left',
                marginTop: 4,
              }}
            >
              {p}
            </Text>,
            summaryTheme.bgColor
          )
        ),
      },
      isSummary
    );
  };

  const summaryText = personalInfo.summary?.trim();
  const objectiveText = personalInfo.objective?.trim();
  const narrativeNode =
    summaryText && objectiveText ? (
      <View>
        {renderNarrativeBlock(labels.summary || 'Summary', summaryText, 'summary')}
        {renderNarrativeBlock(labels.objective || 'Objective', objectiveText, 'objective')}
      </View>
    ) : summaryText ? (
      renderNarrativeBlock(labels.summary || 'Summary', summaryText, 'summary')
    ) : objectiveText ? (
      renderNarrativeBlock(labels.objective || 'Objective', objectiveText, 'objective')
    ) : null;

  const summary = narrativeNode ? tagPdfNode(pdfNodeKeys.summary(), narrativeNode) : null;

  const expTheme = resolveSectionTheme('experience', spec, palette, sidebarKeys);
  const useTimeline = spec.sectionDecoration === 'timeline';
  const expFragments = visibleExp.flatMap((exp, idx) => {
    const expId = exp.id || String(idx);
    return buildEntryFragments({
      sectionKey: 'experience',
      itemId: expId,
      keySuffix: expId,
      header: (
        <>
          <View style={TITLE_ROW}>
            {tagPdfField(
              pdfFieldKeys.itemField('experience', expId, 'position'),
              {
                fontCategory,
                fontSizePt: baseFs,
                fontWeight: 'bold',
                color: expTheme.bodyInk,
                bgColor: expTheme.bgColor,
                editorKind: 'inline',
              },
              <Text
                style={{
                  fontSize: baseFs,
                  fontWeight: 'bold',
                  color: expTheme.bodyInk,
                  flex: 1,
                }}
              >
                {exp.position}
              </Text>
            )}
            {tagPdfField(
              pdfFieldKeys.itemField('experience', expId, 'dates'),
              {
                fontCategory,
                fontSizePt: baseFs,
                fontWeight: 'bold',
                color: expTheme.bodyInk,
                bgColor: expTheme.bgColor,
                editorKind: 'popover',
                popoverKind: 'dates',
              },
              <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: expTheme.bodyInk }}>
                {periodText(exp, presentLabel, labels.docLang)}
              </Text>
            )}
          </View>
          {(exp.company || exp.location) && (
            <View
              style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1, ...rowGap(exp.company) }}
            >
              {tagPdfField(
                pdfFieldKeys.itemField('experience', expId, 'company'),
                {
                  fontCategory,
                  fontSizePt: subFs,
                  fontStyle: 'italic',
                  color: expTheme.subInk,
                  bgColor: expTheme.bgColor,
                  editorKind: 'inline',
                },
                <Text style={{ ...rowShare(exp.company), fontSize: subFs, fontStyle: 'italic', color: expTheme.subInk }}>
                  {exp.company}
                </Text>
              )}
              {exp.location
                ? tagPdfField(
                    pdfFieldKeys.itemField('experience', expId, 'location'),
                    {
                      fontCategory,
                      fontSizePt: subFs,
                      fontStyle: 'italic',
                      color: expTheme.subInk,
                      bgColor: expTheme.bgColor,
                      textAlign: 'right',
                      editorKind: 'inline',
                    },
                    <Text style={{ fontSize: subFs, fontStyle: 'italic', color: expTheme.subInk }}>
                      {exp.location}
                    </Text>
                  )
                : <Text style={{ fontSize: subFs, fontStyle: 'italic', color: expTheme.subInk }}>{''}</Text>}
            </View>
          )}
        </>
      ),
      highlights: exp.highlights,
      subFs,
      lineH,
      bodyInk: expTheme.bodyInk,
      bgColor: expTheme.bgColor,
      fontCategory,
      activeHighlightIndex: activeHighlightFor('experience', expId),
      marginBottom: idx < visibleExp.length - 1 ? spacing.entry : 0,
      useTimeline,
      timelineAccent: expTheme.headingFill,
    });
  });
  const experience =
    expFragments.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('experience'),
          wrapSection('experience', labels.experience || 'Work Experience', {
            lead: expFragments[0],
            rest: expFragments.slice(1),
          })
        )
      : null;

  const eduTheme = resolveSectionTheme('education', spec, palette, sidebarKeys);
  const eduInSidebar = isTwoCol && sidebarKeys.has('education');
  const eduFragments = visibleEdu.flatMap((edu, idx) => {
    const eduId = edu.id || String(idx);
    return buildEntryFragments({
      sectionKey: 'education',
      itemId: eduId,
      keySuffix: eduId,
      header: (
        <>
          <View
            style={{
              ...TITLE_ROW,
              ...(eduInSidebar ? { flexDirection: 'column', alignItems: 'stretch', gap: 1 } : {}),
            }}
          >
            {tagPdfField(
              pdfFieldKeys.itemField('education', eduId, 'degreeField'),
              {
                fontCategory,
                fontSizePt: baseFs,
                fontWeight: 'bold',
                color: eduTheme.bodyInk,
                bgColor: eduTheme.bgColor,
                editorKind: 'popover',
                popoverKind: 'edu-degree',
              },
              <Text
                style={{
                  fontSize: baseFs,
                  fontWeight: 'bold',
                  color: eduTheme.bodyInk,
                  flex: eduInSidebar ? undefined : 1,
                }}
              >
                {saidOf([edu.degree, edu.field]).join(', ')}
              </Text>
            )}
            {tagPdfField(
              pdfFieldKeys.itemField('education', eduId, 'dates'),
              {
                fontCategory,
                fontSizePt: baseFs,
                fontWeight: 'bold',
                color: eduTheme.bodyInk,
                bgColor: eduTheme.bgColor,
                editorKind: 'popover',
                popoverKind: 'dates',
              },
              <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: eduTheme.bodyInk }}>
                {periodText(edu, presentLabel, labels.docLang)}
              </Text>
            )}
          </View>
          <View
            style={{
              flexDirection: eduInSidebar ? 'column' : 'row',
              justifyContent: 'space-between',
              marginTop: 1,
              ...(eduInSidebar ? {} : rowGap(edu.institution)),
            }}
          >
            {tagPdfField(
              pdfFieldKeys.itemField('education', eduId, 'institution'),
              {
                fontCategory,
                fontSizePt: subFs,
                fontStyle: 'italic',
                color: eduTheme.subInk,
                bgColor: eduTheme.bgColor,
                editorKind: 'inline',
              },
              <Text style={{ ...(eduInSidebar ? {} : rowShare(edu.institution)), fontSize: subFs, fontStyle: 'italic', color: eduTheme.subInk }}>
                {edu.institution}
              </Text>
            )}
            {edu.gpa ? (
              <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                <Text style={{ fontSize: subFs, fontStyle: 'italic', color: eduTheme.subInk }}>
                  {'GPA: '}
                </Text>
                {tagPdfField(
                  pdfFieldKeys.itemField('education', eduId, 'gpa'),
                  {
                    fontCategory,
                    fontSizePt: subFs,
                    fontStyle: 'italic',
                    color: eduTheme.subInk,
                    bgColor: eduTheme.bgColor,
                    editorKind: 'inline',
                  },
                  <Text style={{ fontSize: subFs, fontStyle: 'italic', color: eduTheme.subInk }}>
                    {edu.gpa}
                  </Text>
                )}
              </View>
            ) : null}
          </View>
        </>
      ),
      highlights: edu.highlights,
      subFs,
      lineH,
      bodyInk: eduTheme.bodyInk,
      bgColor: eduTheme.bgColor,
      fontCategory,
      activeHighlightIndex: activeHighlightFor('education', eduId),
      marginBottom: idx < visibleEdu.length - 1 ? spacing.entry : 0,
      useTimeline: useTimeline && !eduInSidebar,
      timelineAccent: eduTheme.headingFill,
    });
  });
  const education =
    eduFragments.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('education'),
          wrapSection('education', labels.education || 'Education', {
            lead: eduFragments[0],
            rest: eduFragments.slice(1),
          })
        )
      : null;

  const skillTheme = resolveSectionTheme('skills', spec, palette, sidebarKeys);
  const skillInSidebar = isTwoCol && sidebarKeys.has('skills');
  const effectiveSkillStyle = skillStyleOverride ?? spec.skillStyle;
  const isVisualSkillGrid =
    (effectiveSkillStyle === 'bars' || effectiveSkillStyle === 'dots' || effectiveSkillStyle === 'stars') &&
    !skillInSidebar;
  const isCompactSkillGrid =
    (effectiveSkillStyle === 'compact-grid' && !skillInSidebar) || isVisualSkillGrid;

  const skillNodes = visibleSkills.map(({ skill: sk, entryId }, idx) => {
    const cleanKeywords = saidOf(sk.keywords);

    if (effectiveSkillStyle === 'bars' || effectiveSkillStyle === 'dots' || effectiveSkillStyle === 'stars') {
      const resolved = resolveSkillLevel(sk);
      const visualNode =
        effectiveSkillStyle === 'bars'
          ? renderSkillBar({
              name: sk.name,
              keywords: cleanKeywords,
              level: resolved?.level,
              levelLabel: resolved ? labels.skillLevels?.[resolved.proficiency] : undefined,
              subFs,
              lineH,
              bodyInk: skillTheme.bodyInk,
              subInk: skillTheme.subInk,
              barFill: skillTheme.barFill,
              barTrack: skillTheme.barTrack,
            })
          : renderSkillDots({
              name: sk.name,
              keywords: cleanKeywords,
              level: resolved?.level,
              subFs,
              lineH,
              bodyInk: skillTheme.bodyInk,
              subInk: skillTheme.subInk,
              barFill: skillTheme.barFill,
              barTrack: skillTheme.barTrack,
              shape: effectiveSkillStyle === 'stars' ? 'star' : 'dot',
            });

      return tagPdfNode(
        pdfNodeKeys.item('skills', entryId),
        tagPdfField(
          pdfFieldKeys.itemField('skills', entryId, 'visual'),
          {
            fontCategory,
            fontSizePt: subFs,
            color: skillTheme.bodyInk,
            bgColor: skillTheme.bgColor,
            editorKind: 'popover',
            popoverKind: 'skill-visual',
          },
          <View
            key={entryId}
            wrap={false}
            style={
              isVisualSkillGrid
                ? { width: '48%' }
                : { marginBottom: idx < visibleSkills.length - 1 ? 5.5 : 0 }
            }
          >
            {visualNode}
          </View>
        )
      );
    }

    if (effectiveSkillStyle === 'pills') {
      return tagPdfNode(
        pdfNodeKeys.item('skills', entryId),
        tagPdfField(
          pdfFieldKeys.itemField('skills', entryId, 'visual'),
          {
            fontCategory,
            fontSizePt: subFs,
            color: skillTheme.bodyInk,
            bgColor: skillTheme.bgColor,
            editorKind: 'popover',
            popoverKind: 'skill-visual',
          },
          <View
            key={entryId}
            wrap={false}
            style={{ marginBottom: idx < visibleSkills.length - 1 ? 5 : 1.5 }}
          >
            {sk.name ? (
              <Text
                style={{
                  fontSize: subFs,
                  fontWeight: 'bold',
                  color: skillTheme.bodyInk,
                }}
              >
                {sk.name}
              </Text>
            ) : null}
            {cleanKeywords.length > 0
              ? renderSkillPills({
                  items: cleanKeywords,
                  subFs,
                  bg: skillTheme.pillBg,
                  ink: ensureContrast(skillTheme.pillInk, skillTheme.pillBg, 4.5),
                })
              : null}
          </View>
        )
      );
    }

    return tagPdfNode(
      pdfNodeKeys.item('skills', entryId),
      <View
        key={entryId}
        wrap={false}
        style={
          isCompactSkillGrid
            ? { width: '48%' }
            : { marginBottom: idx < visibleSkills.length - 1 ? 2.5 : 0 }
        }
      >
        {tagPdfField(
          pdfFieldKeys.itemField('skills', entryId, 'inline'),
          {
            fontCategory,
            fontSizePt: subFs,
            lineHeight: lineH,
            color: skillTheme.bodyInk,
            bgColor: skillTheme.bgColor,
            multiline: true,
            editorKind: 'inline',
          },
          <Text style={{ fontSize: subFs, lineHeight: lineH }}>
            {sk.name ? (
              <>
                <Text style={{ fontWeight: 'bold', color: skillTheme.bodyInk }}>
                  {cleanKeywords.length > 0 ? `${sk.name}:\u00A0` : sk.name}
                </Text>
                {cleanKeywords.length > 0 ? (
                  <Text style={{ color: skillTheme.bodyInk }}>{cleanKeywords.join(', ')}</Text>
                ) : null}
              </>
            ) : (
              <Text style={{ color: skillTheme.bodyInk }}>{cleanKeywords.join(', ')}</Text>
            )}
          </Text>
        )}
      </View>
    );
  });

  const skillRows: React.ReactElement[] = isCompactSkillGrid
    ? Array.from({ length: Math.ceil(skillNodes.length / 2) }, (_, pairIdx) => {
        const start = pairIdx * 2;
        const pair = skillNodes.slice(start, start + 2);
        return (
          <View
            key={`skill-row-${pairIdx}`}
            wrap={false}
            style={{
              flexDirection: 'row',
              gap: isVisualSkillGrid ? 16 : 8,
              marginBottom: start + 2 < skillNodes.length ? (isVisualSkillGrid ? 6 : 4) : 0,
            }}
          >
            {pair}
          </View>
        );
      })
    : skillNodes;

  const skills =
    skillRows.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('skills'),
          wrapSection('skills', labels.skills || 'Skills & Competencies', {
            lead: skillRows[0],
            rest: skillRows.slice(1),
          })
        )
      : null;

  const projTheme = resolveSectionTheme('projects', spec, palette, sidebarKeys);
  const projWidthPt = entryWidthPt({
    spec,
    columnWidthPt: isTwoCol && sidebarKeys.has('projects') ? sidebarInnerWidthPt : mainWidthPt,
  });
  const projectFragments = visibleProjects.flatMap((prj, idx) => {
    const prjId = prj.id || String(idx);
    const address = shownAddress(prj.url?.trim() ?? '');
    const isBeside = fitsBeside({
      name: prj.name, nameFs: baseFs, address, addressFs: subFs, fontCategory, widthPt: projWidthPt,
    });
    const addressStyle = { fontSize: subFs, color: projTheme.subInk };
    const addressEl = address
      ? tagPdfField(
          pdfFieldKeys.itemField('projects', prjId, 'url'),
          {
            fontCategory,
            fontSizePt: subFs,
            color: projTheme.subInk,
            bgColor: projTheme.bgColor,
            textAlign: isBeside ? 'right' : 'left',
            editorKind: 'inline',
          },
          isBeside
            ? <Text style={addressStyle} {...linkTo(webHref(prj.url))}>{address}</Text>
            : breakableText(address, lineRoom(projWidthPt, subFs, fontCategory), addressStyle, webHref(prj.url))
        )
      : null;
    return buildEntryFragments({
      sectionKey: 'projects',
      itemId: prjId,
      keySuffix: prjId,
      header: (
        <>
          <View style={TITLE_ROW}>
            {tagPdfField(
              pdfFieldKeys.itemField('projects', prjId, 'name'),
              {
                fontCategory,
                fontSizePt: baseFs,
                fontWeight: 'bold',
                color: projTheme.bodyInk,
                bgColor: projTheme.bgColor,
                editorKind: 'inline',
              },
              <Text
                style={{
                  fontSize: baseFs,
                  fontWeight: 'bold',
                  color: projTheme.bodyInk,
                  flex: 1,
                }}
              >
                {prj.name}
              </Text>
            )}
            {isBeside ? addressEl : null}
          </View>
          {isBeside ? null : addressEl}
          {prj.technologies && prj.technologies.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', marginTop: 1 }}>
              <Text style={{ fontSize: subFs, fontStyle: 'italic', color: projTheme.subInk }}>
                {techPrefix}{' '}
              </Text>
              {tagPdfField(
                pdfFieldKeys.itemField('projects', prjId, 'technologies'),
                {
                  fontCategory,
                  fontSizePt: subFs,
                  fontStyle: 'italic',
                  color: projTheme.subInk,
                  bgColor: projTheme.bgColor,
                  multiline: true,
                  editorKind: 'inline',
                },
                <Text style={{ fontSize: subFs, fontStyle: 'italic', color: projTheme.subInk, flex: 1 }}>
                  {prj.technologies.join(', ')}
                </Text>
              )}
            </View>
          ) : null}
          {prj.description
            ? tagPdfField(
                pdfFieldKeys.itemField('projects', prjId, 'description'),
                {
                  fontCategory,
                  fontSizePt: sumFs,
                  lineHeight: lineH,
                  color: projTheme.bodyInk,
                  bgColor: projTheme.bgColor,
                  textAlign: 'left',
                  multiline: true,
                  editorKind: 'inline',
                },
                <Text
                  style={{
                    fontSize: sumFs,
                    lineHeight: lineH,
                    color: projTheme.bodyInk,
                    marginTop: 2,
                    textAlign: 'left',
                  }}
                >
                  {prj.description}
                </Text>
              )
            : null}
        </>
      ),
      highlights: prj.highlights,
      subFs,
      lineH,
      bodyInk: projTheme.bodyInk,
      bgColor: projTheme.bgColor,
      fontCategory,
      activeHighlightIndex: activeHighlightFor('projects', prjId),
      marginBottom: idx < visibleProjects.length - 1 ? spacing.entry : 0,
      useTimeline,
      timelineAccent: projTheme.headingFill,
    });
  });
  const projects =
    projectFragments.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('projects'),
          wrapSection('projects', labels.projects || 'Key Projects', {
            lead: projectFragments[0],
            rest: projectFragments.slice(1),
          })
        )
      : null;

  const langTheme = resolveSectionTheme('languages', spec, palette, sidebarKeys);
  const langInSidebar = isTwoCol && sidebarKeys.has('languages');
  const languages =
    visibleLangs.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('languages'),
          wrapSection('languages', labels.languages || 'Languages', {
            lead: (
              <View
                wrap={visibleLangs.length <= 8 ? false : undefined}
                style={{
                  flexDirection: langInSidebar ? 'column' : 'row',
                  flexWrap: 'wrap',
                  gap: langInSidebar ? 2.5 : 12,
                }}
              >
                {visibleLangs.map((lg, idx) => {
                  const fluencyText =
                    labels.fluency?.[
                      lg.fluency as keyof NonNullable<ResumePdfLabels['fluency']>
                    ] ||
                    FLUENCY_DISPLAY[lg.fluency] ||
                    lg.fluency;
                  const detail = lg.certification?.trim()
                    ? `${fluencyText} (${lg.certification.trim()})`
                    : fluencyText;
                  return tagPdfNode(
                    pdfNodeKeys.item('languages', lg.id),
                    tagPdfField(
                      pdfFieldKeys.itemField('languages', lg.id, 'language'),
                      {
                        fontCategory,
                        fontSizePt: subFs,
                        lineHeight: lineH,
                        color: langTheme.bodyInk,
                        bgColor: langTheme.bgColor,
                        editorKind: 'popover',
                        popoverKind: 'language',
                      },
                      <Text key={lg.id || idx} style={{ fontSize: subFs, lineHeight: lineH }}>
                        <Text style={{ fontWeight: 'bold', color: langTheme.bodyInk }}>
                          {`${lg.language}:\u00A0`}
                        </Text>
                        <Text style={{ color: langTheme.bodyInk }}>{detail}</Text>
                      </Text>
                    )
                  );
                })}
              </View>
            ),
          })
        )
      : null;

  const certTheme = resolveSectionTheme('certifications', spec, palette, sidebarKeys);
  const certCards = visibleCerts.map((c, idx) => {
    const certId = c.id || String(idx);
    return tagPdfNode(
      pdfNodeKeys.item('certifications', certId),
      <View
        key={certId}
        wrap={false}
        style={{ marginBottom: idx < visibleCerts.length - 1 ? spacing.shortEntry : 0 }}
      >
        <View style={TITLE_ROW}>
          {tagPdfField(
            pdfFieldKeys.itemField('certifications', certId, 'title'),
            {
              fontCategory,
              fontSizePt: baseFs,
              fontWeight: 'bold',
              color: certTheme.bodyInk,
              bgColor: certTheme.bgColor,
              editorKind: 'inline',
            },
            <Text
              style={{
                fontSize: baseFs,
                fontWeight: 'bold',
                color: certTheme.bodyInk,
                flex: 1,
              }}
              {...linkTo(webHref(c.url))}
            >
              {c.title}
            </Text>
          )}
          {c.date
            ? tagPdfField(
                pdfFieldKeys.itemField('certifications', certId, 'date'),
                {
                  fontCategory,
                  fontSizePt: subFs,
                  fontWeight: 'bold',
                  color: certTheme.bodyInk,
                  bgColor: certTheme.bgColor,
                  textAlign: 'right',
                  editorKind: 'inline',
                },
                <Text style={{ fontSize: subFs, fontWeight: 'bold', color: certTheme.bodyInk }}>
                  {printedDate(c.date, labels.docLang)}
                </Text>
              )
            : null}
        </View>
        {buildDetailLine({
          sectionKey: 'certifications',
          itemId: certId,
          first: { field: 'issuer', value: c.issuer },
          second: { field: 'description', value: c.description },
          widthPt: isTwoCol && sidebarKeys.has('certifications') ? sidebarInnerWidthPt : mainWidthPt,
          isNarrow: isTwoCol && sidebarKeys.has('certifications'),
          fontSize: subFs,
          ink: certTheme.subInk,
          bgColor: certTheme.bgColor,
          fontCategory,
        })}
      </View>
    );
  });
  const certifications =
    certCards.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('certifications'),
          wrapSection('certifications', labels.certifications || 'Certifications', {
            lead: certCards[0],
            rest: certCards.slice(1),
          })
        )
      : null;

  const awardTheme = resolveSectionTheme('awards', spec, palette, sidebarKeys);
  const awardCards = visibleAwards.map((a, idx) => {
    const awardId = a.id || String(idx);
    return tagPdfNode(
      pdfNodeKeys.item('awards', awardId),
      <View
        key={awardId}
        wrap={false}
        style={{ marginBottom: idx < visibleAwards.length - 1 ? spacing.shortEntry : 0 }}
      >
        <View style={TITLE_ROW}>
          {tagPdfField(
            pdfFieldKeys.itemField('awards', awardId, 'title'),
            {
              fontCategory,
              fontSizePt: baseFs,
              fontWeight: 'bold',
              color: awardTheme.bodyInk,
              bgColor: awardTheme.bgColor,
              editorKind: 'inline',
            },
            <Text
              style={{
                fontSize: baseFs,
                fontWeight: 'bold',
                color: awardTheme.bodyInk,
                flex: 1,
              }}
            >
              {a.title}
            </Text>
          )}
          {a.date
            ? tagPdfField(
                pdfFieldKeys.itemField('awards', awardId, 'date'),
                {
                  fontCategory,
                  fontSizePt: subFs,
                  fontWeight: 'bold',
                  color: awardTheme.bodyInk,
                  bgColor: awardTheme.bgColor,
                  textAlign: 'right',
                  editorKind: 'inline',
                },
                <Text style={{ fontSize: subFs, fontWeight: 'bold', color: awardTheme.bodyInk }}>
                  {printedDate(a.date, labels.docLang)}
                </Text>
              )
            : null}
        </View>
        {buildDetailLine({
          sectionKey: 'awards',
          itemId: awardId,
          first: { field: 'awarder', value: a.awarder },
          second: { field: 'url', value: shownAddress(a.url ?? ''), href: webHref(a.url) },
          widthPt: isTwoCol && sidebarKeys.has('awards') ? sidebarInnerWidthPt : mainWidthPt,
          isNarrow: isTwoCol && sidebarKeys.has('awards'),
          fontSize: subFs,
          ink: awardTheme.subInk,
          bgColor: awardTheme.bgColor,
          fontCategory,
        })}
        {a.description
          ? tagPdfField(
              pdfFieldKeys.itemField('awards', awardId, 'description'),
              {
                fontCategory,
                fontSizePt: sumFs,
                color: awardTheme.bodyInk,
                bgColor: awardTheme.bgColor,
                multiline: true,
                editorKind: 'inline',
              },
              <Text style={{ fontSize: sumFs, color: awardTheme.bodyInk, marginTop: 1.5 }}>
                {a.description}
              </Text>
            )
          : null}
      </View>
    );
  });
  const awards =
    awardCards.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('awards'),
          wrapSection('awards', labels.awards || 'Awards & Honors', {
            lead: awardCards[0],
            rest: awardCards.slice(1),
          })
        )
      : null;

  const volTheme = resolveSectionTheme('volunteer', spec, palette, sidebarKeys);
  const volunteerFragments = visibleVolunteer.flatMap((v, idx) => {
    const volId = v.id || String(idx);
    return buildEntryFragments({
      sectionKey: 'volunteer',
      itemId: volId,
      keySuffix: volId,
      header: (
        <>
          <View style={TITLE_ROW}>
            {tagPdfField(
              pdfFieldKeys.itemField('volunteer', volId, 'position'),
              {
                fontCategory,
                fontSizePt: baseFs,
                fontWeight: 'bold',
                color: volTheme.bodyInk,
                bgColor: volTheme.bgColor,
                editorKind: 'inline',
              },
              <Text
                style={{
                  fontSize: baseFs,
                  fontWeight: 'bold',
                  color: volTheme.bodyInk,
                  flex: 1,
                }}
              >
                {v.position}
              </Text>
            )}
            {tagPdfField(
              pdfFieldKeys.itemField('volunteer', volId, 'dates'),
              {
                fontCategory,
                fontSizePt: baseFs,
                fontWeight: 'bold',
                color: volTheme.bodyInk,
                bgColor: volTheme.bgColor,
                editorKind: 'popover',
                popoverKind: 'dates',
              },
              <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: volTheme.bodyInk }}>
                {periodText(v, presentLabel, labels.docLang)}
              </Text>
            )}
          </View>
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1, ...rowGap(v.organization) }}
          >
            {tagPdfField(
              pdfFieldKeys.itemField('volunteer', volId, 'organization'),
              {
                fontCategory,
                fontSizePt: subFs,
                fontStyle: 'italic',
                color: volTheme.subInk,
                bgColor: volTheme.bgColor,
                editorKind: 'inline',
              },
              <Text style={{ ...rowShare(v.organization), fontSize: subFs, fontStyle: 'italic', color: volTheme.subInk }}>
                {v.organization}
              </Text>
            )}
            {v.location
              ? tagPdfField(
                  pdfFieldKeys.itemField('volunteer', volId, 'location'),
                  {
                    fontCategory,
                    fontSizePt: subFs,
                    fontStyle: 'italic',
                    color: volTheme.subInk,
                    bgColor: volTheme.bgColor,
                    textAlign: 'right',
                    editorKind: 'inline',
                  },
                  <Text style={{ fontSize: subFs, fontStyle: 'italic', color: volTheme.subInk }}>
                    {v.location}
                  </Text>
                )
              : null}
          </View>
        </>
      ),
      highlights: v.highlights,
      subFs,
      lineH,
      bodyInk: volTheme.bodyInk,
      bgColor: volTheme.bgColor,
      fontCategory,
      activeHighlightIndex: activeHighlightFor('volunteer', volId),
      marginBottom: idx < visibleVolunteer.length - 1 ? spacing.entry : 0,
      useTimeline,
      timelineAccent: volTheme.headingFill,
    });
  });
  const volunteer =
    volunteerFragments.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('volunteer'),
          wrapSection('volunteer', labels.volunteer || 'Volunteer Experience', {
            lead: volunteerFragments[0],
            rest: volunteerFragments.slice(1),
          })
        )
      : null;

  const intTheme = resolveSectionTheme('interests', spec, palette, sidebarKeys);
  const interestItems = visibleInterests.map((it, idx) => {
    const intId = it.id || String(idx);
    const keywords = saidOf(it.keywords).join(', ');
    return tagPdfNode(
      pdfNodeKeys.item('interests', intId),
      <View
        key={intId}
        wrap={false}
        style={{ marginBottom: idx < visibleInterests.length - 1 ? 2 : 0 }}
      >
        {tagPdfField(
          pdfFieldKeys.itemField('interests', intId, 'inline'),
          {
            fontCategory,
            fontSizePt: subFs,
            lineHeight: lineH,
            color: intTheme.bodyInk,
            bgColor: intTheme.bgColor,
            multiline: true,
            editorKind: 'inline',
          },
          <Text style={{ fontSize: subFs, lineHeight: lineH }}>
            <Text style={{ fontWeight: 'bold', color: intTheme.bodyInk }}>
              {it.name && keywords ? `${it.name}: ` : it.name}
            </Text>
            {keywords ? (
              <Text style={{ color: intTheme.bodyInk }}>{keywords}</Text>
            ) : null}
          </Text>
        )}
      </View>
    );
  });
  const interests =
    interestItems.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('interests'),
          wrapSection(
            'interests',
            labels.interests || 'Interests',
            interestItems.length <= 4
              ? { lead: <View wrap={false}>{interestItems}</View> }
              : { lead: interestItems[0], rest: interestItems.slice(1) }
          )
        )
      : null;

  const refTheme = resolveSectionTheme('references', spec, palette, sidebarKeys);
  const refInSidebar = isTwoCol && sidebarKeys.has('references');
  const refCards = visibleRefs.map((rf, idx) => {
    const refId = rf.id || String(idx);
    return tagPdfNode(
      pdfNodeKeys.item('references', refId),
      <View
        key={refId}
        wrap={false}
        style={{
          width: refInSidebar ? '100%' : '48%',
          marginBottom: refInSidebar && idx < visibleRefs.length - 1 ? 8 : 0,
        }}
      >
        {tagPdfField(
          pdfFieldKeys.itemField('references', refId, 'name'),
          {
            fontCategory,
            fontSizePt: baseFs,
            fontWeight: 'bold',
            color: refTheme.bodyInk,
            bgColor: refTheme.bgColor,
            editorKind: 'inline',
          },
          <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: refTheme.bodyInk }}>
            {rf.name}
          </Text>
        )}
        {tagPdfField(
          pdfFieldKeys.itemField('references', refId, 'role'),
          {
            fontCategory,
            fontSizePt: subFs,
            fontStyle: 'italic',
            color: refTheme.subInk,
            bgColor: refTheme.bgColor,
            editorKind: 'popover',
            popoverKind: 'ref-role',
          },
          <Text style={{ fontSize: subFs, fontStyle: 'italic', color: refTheme.subInk }}>
            {saidOf([rf.position, rf.company]).join(', ')}
          </Text>
        )}
        {(rf.email || rf.phone)
          ? tagPdfField(
              pdfFieldKeys.itemField('references', refId, 'contact'),
              {
                fontCategory,
                fontSizePt: 9,
                color: refTheme.subInk,
                bgColor: refTheme.bgColor,
                editorKind: 'popover',
                popoverKind: 'ref-contact',
              },
              <Text style={{ fontSize: 9, color: refTheme.subInk }}>
                {rf.email ? <Text {...linkTo(mailHref(rf.email))}>{rf.email}</Text> : ''}
                {rf.email && rf.phone ? ' · ' : ''}
                {rf.phone ? <Text {...linkTo(telHref(rf.phone))}>{keepContactItemTogether(rf.phone)}</Text> : ''}
              </Text>
            )
          : null}
        {rf.description
          ? tagPdfField(
              pdfFieldKeys.itemField('references', refId, 'description'),
              {
                fontCategory,
                fontSizePt: 9,
                color: refTheme.bodyInk,
                bgColor: refTheme.bgColor,
                multiline: true,
                editorKind: 'inline',
              },
              <Text style={{ fontSize: 9, color: refTheme.bodyInk, marginTop: 1 }}>
                {rf.description}
              </Text>
            )
          : null}
      </View>
    );
  });
  const refRows: React.ReactElement[] = refInSidebar
    ? refCards
    : Array.from({ length: Math.ceil(refCards.length / 2) }, (_, pairIdx) => {
        const start = pairIdx * 2;
        const pair = refCards.slice(start, start + 2);
        return (
          <View
            key={`ref-row-${pairIdx}`}
            wrap={false}
            style={{
              flexDirection: 'row',
              gap: 10,
              marginBottom: start + 2 < refCards.length ? 8 : 0,
            }}
          >
            {pair}
          </View>
        );
      });
  const references =
    refRows.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('references'),
          wrapSection('references', labels.references || 'References', {
            lead: refRows[0],
            rest: refRows.slice(1),
          })
        )
      : null;

  return {
    summary,
    experience,
    projects,
    education,
    skills,
    languages,
    certifications,
    awards,
    volunteer,
    interests,
    references,
  };
}
