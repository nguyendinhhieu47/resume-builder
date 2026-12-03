import React from 'react';
import { View, Text } from '@formepdf/react';
import type { CvContent, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import { pdfNodeKeys, tagPdfNode } from './page-map';
import {
  BulletRows,
  SectionHeading,
  renderSkillBar,
  renderSkillDots,
  renderSkillPills,
  renderTimelineEntry,
} from './pdf-primitives';
import type { PdfPalette, ResumePdfLabels } from './pdf-theme';
import {
  isLightHex,
  mixHex,
  resolveSkillLevel,
  type TemplateSkillStyle,
  type TemplateStyleSpec,
} from './template-specs';

export interface BuildPdfSectionsInput {
  content: CvContent;
  spec: TemplateStyleSpec;
  skillStyleOverride?: TemplateSkillStyle;
  isTwoCol: boolean;
  sidebarKeys: Set<ResumeSectionOrderKey>;
  sectionIndexMap: Map<ResumeSectionOrderKey, number>;
  baseFs: number;
  subFs: number;
  sumFs: number;
  secFs: number;
  lineH: number;
  palette: PdfPalette;
  labels: ResumePdfLabels;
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
  secRule: string;
  pillBg: string;
  pillInk: string;
  barFill: string;
  barTrack: string;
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
    return {
      bodyInk: palette.bodyInk,
      subInk: palette.subInk,
      secTitleInk: palette.secTitleInk,
      secRule: palette.secRule,
      pillBg: palette.pillBg,
      pillInk: palette.pillInk,
      barFill: palette.secTitleInk,
      barTrack: spec.isDarkPaper
        ? mixHex(palette.pageBg, '#ffffff', 0.82)
        : mixHex(palette.pageBg, '#09090b', 0.9),
    };
  }

  const sBg = palette.sidebarBg || palette.pageBg;
  const sInk = palette.sidebarInk || palette.bodyInk;
  const sSub = palette.sidebarSubInk || palette.subInk;
  const isSolid = spec.sidebarStyle === 'solid-primary' || spec.sidebarStyle === 'solid-dark';

  if (spec.sidebarStyle === 'solid-primary') {
    const lightBg = isLightHex(sBg);
    return {
      bodyInk: sInk,
      subInk: sSub,
      secTitleInk: sInk,
      secRule: sSub,
      pillBg: lightBg ? mixHex(sBg, '#09090b', 0.86) : mixHex(sBg, '#ffffff', 0.78),
      pillInk: sInk,
      barFill: sInk,
      barTrack: lightBg ? mixHex(sBg, '#09090b', 0.82) : mixHex(sBg, '#ffffff', 0.72),
    };
  }

  const darkSidebar = spec.sidebarStyle === 'solid-dark' || spec.isDarkPaper;
  return {
    bodyInk: sInk,
    subInk: sSub,
    secTitleInk: palette.secTitleInk,
    secRule: palette.secRule,
    pillBg: isSolid ? palette.accentSoft : palette.pillBg,
    pillInk: isSolid ? sInk : palette.pillInk,
    barFill: palette.secTitleInk,
    barTrack: darkSidebar ? mixHex(sBg, '#ffffff', 0.82) : mixHex(sBg, '#09090b', 0.88),
  };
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
  marginBottom,
  useTimeline,
  timelineAccent,
}: BuildEntryFragmentsInput): React.ReactElement[] {
  const cleanHighlights = (highlights || []).filter((b) => b && b.trim().length > 0);
  const itemKey = pdfNodeKeys.item(sectionKey, itemId ?? String(keySuffix));

  if (cleanHighlights.length <= 4) {
    const card = (
      <View
        key={keySuffix}
        wrap={false}
        style={{ marginBottom: useTimeline ? 0 : marginBottom }}
      >
        {header}
        {BulletRows({
          items: cleanHighlights,
          subFs,
          lineH,
          bodyInk,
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
        items: cleanHighlights.slice(0, 2),
        subFs,
        lineH,
        bodyInk,
      })}
    </View>
  );

  const tailCard = (
    <View
      key={`${keySuffix}-tail`}
      style={{ marginBottom: useTimeline ? 0 : marginBottom }}
    >
      {BulletRows({
        items: cleanHighlights.slice(2),
        subFs,
        lineH,
        bodyInk,
        marginTop: 2,
      })}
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
    tagPdfNode(
      itemKey,
      useTimeline
        ? renderTimelineEntry({
            children: tailCard,
            accent: timelineAccent,
            marginBottom,
            continuation: true,
          })
        : tailCard
    ),
  ];
}

export function buildResumePdfSections({
  content,
  spec,
  skillStyleOverride,
  isTwoCol,
  sidebarKeys,
  sectionIndexMap,
  baseFs,
  subFs,
  sumFs,
  secFs,
  lineH,
  palette,
  labels,
}: BuildPdfSectionsInput): Record<ResumeSectionOrderKey, React.ReactNode> {
  const tpl = spec.id;
  const isCompact = spec.defaultMarginMm <= 13 || tpl === 'compact-dense';
  const { personalInfo } = content;
  const presentLabel = labels.present || 'Present';
  const techPrefix = labels.technologies || 'Tools & Tags:';

  const visibleExp = (content.experience || []).filter((e) => !e.hidden);
  const visibleEdu = (content.education || []).filter((e) => !e.hidden);
  const visibleSkills = (content.skills || [])
    .map((skill, origIdx) => ({ skill, entryId: skill.id ?? `skill-${origIdx}` }))
    .filter(({ skill }) => !skill.hidden && (skill.keywords?.length || skill.name));
  const visibleProjects = (content.projects || []).filter((p) => !p.hidden);
  const visibleLangs = (content.languages || []).filter(
    (l) => !l.hidden && l.language?.trim()
  );
  const visibleCerts = (content.certifications || []).filter((c) => !c.hidden);
  const visibleAwards = (content.awards || []).filter((a) => !a.hidden && a.title);
  const visibleVolunteer = (content.volunteer || []).filter(
    (v) => !v.hidden && (v.position || v.organization)
  );
  const visibleInterests = (content.interests || []).filter(
    (i) => !i.hidden && (i.name || i.keywords?.length)
  );
  const visibleRefs = (content.references || []).filter(
    (r) => !r.hidden && (r.name || r.company)
  );

  const wrapSection = (
    key: ResumeSectionOrderKey,
    title: string,
    flow: SectionFlow
  ): React.ReactElement => {
    const theme = resolveSectionTheme(key, spec, palette, sidebarKeys);
    const inSidebar = isTwoCol && sidebarKeys.has(key);
    const restNodes = (flow.rest || []).filter((node) => node != null);
    const hasRest = restNodes.length > 0;

    if (spec.layoutMode === 'labeled-rows') {
      const rowStyle = {
        flexDirection: 'row' as const,
        gap: 12,
        borderTopWidth: 0.9,
        borderColor: theme.secRule,
        paddingTop: 6,
        marginTop: 7,
      };
      const labelCol = (
        <View style={{ width: '25%' }}>
          <Text
            style={{
              fontSize: Math.max(8, secFs - 1.5),
              fontWeight: 'bold',
              color: theme.secTitleInk,
              letterSpacing: 0.6,
            }}
          >
            {title.toUpperCase()}
          </Text>
        </View>
      );

      if (!hasRest) {
        return (
          <View wrap={false} style={rowStyle}>
            {labelCol}
            <View style={{ width: '75%' }}>{flow.lead}</View>
          </View>
        );
      }

      return (
        <View>
          <View wrap={false} style={rowStyle}>
            {labelCol}
            <View style={{ width: '75%' }}>{flow.lead}</View>
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ width: '25%' }} />
            <View style={{ width: '75%' }}>{restNodes}</View>
          </View>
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
      headingStyle: spec.headingStyle,
      sectionIndex: sectionIndexMap.get(key) ?? 1,
      accentSoft: palette.accentSoft,
      pillBg: theme.pillBg,
      pillInk: theme.pillInk,
      isCompact,
      insideCard: spec.sectionDecoration === 'card',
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
  const renderNarrativeBlock = (title: string, text: string): React.ReactElement => {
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
          <Text
            style={{
              fontSize: baseFs + 1,
              fontStyle: 'italic',
              lineHeight: lineH + 0.08,
              color: summaryTheme.bodyInk,
            }}
          >
            {text}
          </Text>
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

    if (spec.summaryStyle === 'tinted-card') {
      if (!hasRestParagraphs) {
        return wrapSection('summary', title, {
          lead: (
            <View
              style={{
                backgroundColor: summaryTheme.pillBg,
                paddingHorizontal: 9,
                paddingVertical: 7,
                borderRadius: 4,
              }}
            >
              <Text
                style={{
                  fontSize: sumFs,
                  lineHeight: lineH,
                  color: summaryTheme.bodyInk,
                  textAlign: 'justify',
                }}
              >
                {leadParagraph}
              </Text>
            </View>
          ),
        });
      }

      return wrapSection('summary', title, {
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
            <Text
              style={{
                fontSize: sumFs,
                lineHeight: lineH,
                color: summaryTheme.bodyInk,
                textAlign: 'justify',
              }}
            >
              {leadParagraph}
            </Text>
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
            <Text
              style={{
                fontSize: sumFs,
                lineHeight: lineH,
                color: summaryTheme.bodyInk,
                textAlign: 'justify',
              }}
            >
              {p}
            </Text>
          </View>
        )),
      });
    }

    if (spec.summaryStyle === 'left-quote') {
      return wrapSection('summary', title, {
        lead: (
          <View
            style={{
              borderLeftWidth: 2,
              borderColor: summaryTheme.secTitleInk,
              paddingLeft: 8,
            }}
          >
            <Text
              style={{
                fontSize: sumFs,
                lineHeight: lineH,
                color: summaryTheme.bodyInk,
                textAlign: 'justify',
              }}
            >
              {leadParagraph}
            </Text>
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
            <Text
              style={{
                fontSize: sumFs,
                lineHeight: lineH,
                color: summaryTheme.bodyInk,
                textAlign: 'justify',
              }}
            >
              {p}
            </Text>
          </View>
        )),
      });
    }

    return wrapSection('summary', title, {
      lead: (
        <Text
          style={{
            fontSize: sumFs,
            lineHeight: lineH,
            color: summaryTheme.bodyInk,
            textAlign: 'justify',
          }}
        >
          {leadParagraph}
        </Text>
      ),
      rest: restParagraphs.map((p, idx) => (
        <Text
          key={idx}
          style={{
            fontSize: sumFs,
            lineHeight: lineH,
            color: summaryTheme.bodyInk,
            textAlign: 'justify',
            marginTop: 4,
          }}
        >
          {p}
        </Text>
      )),
    });
  };

  const summaryText = personalInfo.summary?.trim();
  const objectiveText = personalInfo.objective?.trim();
  const narrativeNode =
    summaryText && objectiveText ? (
      <View>
        {renderNarrativeBlock(labels.summary || 'Summary', summaryText)}
        {renderNarrativeBlock(labels.objective || 'Objective', objectiveText)}
      </View>
    ) : summaryText ? (
      renderNarrativeBlock(labels.summary || 'Summary', summaryText)
    ) : objectiveText ? (
      renderNarrativeBlock(labels.objective || 'Objective', objectiveText)
    ) : null;

  const summary = narrativeNode ? tagPdfNode(pdfNodeKeys.summary(), narrativeNode) : null;

  const expTheme = resolveSectionTheme('experience', spec, palette, sidebarKeys);
  const useTimeline = spec.sectionDecoration === 'timeline';
  const expMarginBottom = isCompact ? 5 : 7;
  const expFragments = visibleExp.flatMap((exp, idx) =>
    buildEntryFragments({
      sectionKey: 'experience',
      itemId: exp.id,
      keySuffix: exp.id || idx,
      header: (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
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
            <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: expTheme.bodyInk }}>
              {exp.startDate} –{' '}
              {exp.isCurrentRole ? presentLabel : exp.endDate || presentLabel}
            </Text>
          </View>
          {(exp.company || exp.location) && (
            <View
              style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}
            >
              <Text style={{ fontSize: subFs, fontStyle: 'italic', color: expTheme.subInk }}>
                {exp.company}
              </Text>
              <Text style={{ fontSize: subFs, fontStyle: 'italic', color: expTheme.subInk }}>
                {exp.location || ''}
              </Text>
            </View>
          )}
        </>
      ),
      highlights: exp.highlights,
      subFs,
      lineH,
      bodyInk: expTheme.bodyInk,
      marginBottom: idx < visibleExp.length - 1 ? expMarginBottom : 0,
      useTimeline,
      timelineAccent: expTheme.secTitleInk,
    })
  );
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
  const eduFragments = visibleEdu.flatMap((edu, idx) =>
    buildEntryFragments({
      sectionKey: 'education',
      itemId: edu.id,
      keySuffix: edu.id || idx,
      header: (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text
              style={{
                fontSize: baseFs,
                fontWeight: 'bold',
                color: eduTheme.bodyInk,
                flex: 1,
              }}
            >
              {edu.degree}
              {edu.field ? `, ${edu.field}` : ''}
            </Text>
            <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: eduTheme.bodyInk }}>
              {edu.startDate} – {edu.endDate || presentLabel}
            </Text>
          </View>
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}
          >
            <Text style={{ fontSize: subFs, fontStyle: 'italic', color: eduTheme.subInk }}>
              {edu.institution}
            </Text>
            {edu.gpa ? (
              <Text style={{ fontSize: subFs, fontStyle: 'italic', color: eduTheme.subInk }}>
                GPA: {edu.gpa}
              </Text>
            ) : null}
          </View>
        </>
      ),
      highlights: edu.highlights,
      subFs,
      lineH,
      bodyInk: eduTheme.bodyInk,
      marginBottom: idx < visibleEdu.length - 1 ? 6 : 0,
      useTimeline: useTimeline && !eduInSidebar,
      timelineAccent: eduTheme.secTitleInk,
    })
  );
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
    (effectiveSkillStyle === 'bars' || effectiveSkillStyle === 'dots') && !skillInSidebar;
  const isCompactSkillGrid =
    (effectiveSkillStyle === 'compact-grid' && !skillInSidebar) || isVisualSkillGrid;

  const skillNodes = visibleSkills.map(({ skill: sk, entryId }, idx) => {
    const cleanKeywords = (sk.keywords || []).filter((k) => k && k.trim().length > 0);
    const pillItems =
      cleanKeywords.length > 0
        ? cleanKeywords
        : !sk.name
          ? [sk.category || 'Competency']
          : [];

    if (effectiveSkillStyle === 'bars' || effectiveSkillStyle === 'dots') {
      const resolved = resolveSkillLevel(sk);
      const visualNode =
        effectiveSkillStyle === 'bars'
          ? renderSkillBar({
              name: sk.name,
              keywords: cleanKeywords,
              level: resolved.level,
              levelLabel: resolved.label,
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
              level: resolved.level,
              subFs,
              lineH,
              bodyInk: skillTheme.bodyInk,
              subInk: skillTheme.subInk,
              barFill: skillTheme.barFill,
              barTrack: skillTheme.barTrack,
            });

      return tagPdfNode(
        pdfNodeKeys.item('skills', entryId),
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
      );
    }

    if (effectiveSkillStyle === 'pills') {
      return tagPdfNode(
        pdfNodeKeys.item('skills', entryId),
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
          {pillItems.length > 0
            ? renderSkillPills({
                items: pillItems,
                subFs,
                bg: skillTheme.pillBg,
                ink: skillTheme.pillInk,
              })
            : null}
        </View>
      );
    }

    const inlineFallback = cleanKeywords.join(', ') || sk.category || 'Competency';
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
        <Text style={{ fontSize: subFs, lineHeight: lineH }}>
          {sk.name ? (
            <>
              <Text style={{ fontWeight: 'bold', color: skillTheme.bodyInk }}>
                {cleanKeywords.length > 0 ? `${sk.name}: ` : sk.name}
              </Text>
              {cleanKeywords.length > 0 ? (
                <Text style={{ color: skillTheme.bodyInk }}>{cleanKeywords.join(', ')}</Text>
              ) : null}
            </>
          ) : (
            <Text style={{ color: skillTheme.bodyInk }}>{inlineFallback}</Text>
          )}
        </Text>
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
  const projMarginBottom = isCompact ? 5 : 7;
  const projectFragments = visibleProjects.flatMap((prj, idx) =>
    buildEntryFragments({
      sectionKey: 'projects',
      itemId: prj.id,
      keySuffix: prj.id || idx,
      header: (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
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
            {prj.url ? (
              <Text style={{ fontSize: subFs, color: projTheme.subInk }}>{prj.url}</Text>
            ) : null}
          </View>
          {prj.technologies && prj.technologies.length > 0 ? (
            <Text
              style={{
                fontSize: subFs,
                fontStyle: 'italic',
                color: projTheme.subInk,
                marginTop: 1,
              }}
            >
              {techPrefix} {prj.technologies.join(', ')}
            </Text>
          ) : null}
          {prj.description ? (
            <Text
              style={{
                fontSize: sumFs,
                lineHeight: lineH,
                color: projTheme.bodyInk,
                marginTop: 2,
                textAlign: 'justify',
              }}
            >
              {prj.description}
            </Text>
          ) : null}
        </>
      ),
      highlights: prj.highlights,
      subFs,
      lineH,
      bodyInk: projTheme.bodyInk,
      marginBottom: idx < visibleProjects.length - 1 ? projMarginBottom : 0,
      useTimeline,
      timelineAccent: projTheme.secTitleInk,
    })
  );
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
                  const fluencyText = FLUENCY_DISPLAY[lg.fluency] || lg.fluency;
                  const detail = lg.certification?.trim()
                    ? `${fluencyText} (${lg.certification.trim()})`
                    : fluencyText;
                  return tagPdfNode(
                    pdfNodeKeys.item('languages', lg.id),
                    <Text key={lg.id || idx} style={{ fontSize: subFs, lineHeight: lineH }}>
                      <Text style={{ fontWeight: 'bold', color: langTheme.bodyInk }}>
                        {lg.language}:{' '}
                      </Text>
                      <Text style={{ color: langTheme.bodyInk }}>{detail}</Text>
                    </Text>
                  );
                })}
              </View>
            ),
          })
        )
      : null;

  const certTheme = resolveSectionTheme('certifications', spec, palette, sidebarKeys);
  const certCards = visibleCerts.map((c, idx) =>
    tagPdfNode(
      pdfNodeKeys.item('certifications', c.id),
      <View
        key={c.id || idx}
        wrap={false}
        style={{ marginBottom: idx < visibleCerts.length - 1 ? 4.5 : 0 }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
          <Text
            style={{
              fontSize: baseFs,
              fontWeight: 'bold',
              color: certTheme.bodyInk,
              flex: 1,
            }}
          >
            {c.title}
          </Text>
          {c.date ? (
            <Text style={{ fontSize: subFs, fontWeight: 'bold', color: certTheme.bodyInk }}>
              {c.date}
            </Text>
          ) : null}
        </View>
        {(c.issuer || c.description) && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}>
            <Text style={{ fontSize: subFs, fontStyle: 'italic', color: certTheme.subInk }}>
              {c.issuer}
            </Text>
            {c.description ? (
              <Text style={{ fontSize: subFs, fontStyle: 'italic', color: certTheme.subInk }}>
                {c.description}
              </Text>
            ) : null}
          </View>
        )}
      </View>
    )
  );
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
  const awardCards = visibleAwards.map((a, idx) =>
    tagPdfNode(
      pdfNodeKeys.item('awards', a.id),
      <View
        key={a.id || idx}
        wrap={false}
        style={{ marginBottom: idx < visibleAwards.length - 1 ? 4.5 : 0 }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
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
          {a.date ? (
            <Text style={{ fontSize: subFs, fontWeight: 'bold', color: awardTheme.bodyInk }}>
              {a.date}
            </Text>
          ) : null}
        </View>
        {(a.awarder || a.url) && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}>
            <Text style={{ fontSize: subFs, fontStyle: 'italic', color: awardTheme.subInk }}>
              {a.awarder}
            </Text>
            {a.url ? (
              <Text style={{ fontSize: subFs, fontStyle: 'italic', color: awardTheme.subInk }}>
                {a.url}
              </Text>
            ) : null}
          </View>
        )}
        {a.description ? (
          <Text style={{ fontSize: sumFs, color: awardTheme.bodyInk, marginTop: 1.5 }}>
            {a.description}
          </Text>
        ) : null}
      </View>
    )
  );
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
  const volunteerFragments = visibleVolunteer.flatMap((v, idx) =>
    buildEntryFragments({
      sectionKey: 'volunteer',
      itemId: v.id,
      keySuffix: v.id || idx,
      header: (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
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
            <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: volTheme.bodyInk }}>
              {v.startDate} – {v.isCurrentRole ? presentLabel : v.endDate || presentLabel}
            </Text>
          </View>
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}
          >
            <Text style={{ fontSize: subFs, fontStyle: 'italic', color: volTheme.subInk }}>
              {v.organization}
            </Text>
            {v.location ? (
              <Text style={{ fontSize: subFs, fontStyle: 'italic', color: volTheme.subInk }}>
                {v.location}
              </Text>
            ) : null}
          </View>
        </>
      ),
      highlights: v.highlights,
      subFs,
      lineH,
      bodyInk: volTheme.bodyInk,
      marginBottom: idx < visibleVolunteer.length - 1 ? 5 : 0,
      useTimeline,
      timelineAccent: volTheme.secTitleInk,
    })
  );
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
  const interestItems = visibleInterests.map((it, idx) =>
    tagPdfNode(
      pdfNodeKeys.item('interests', it.id),
      <View
        key={it.id || idx}
        wrap={false}
        style={{ marginBottom: idx < visibleInterests.length - 1 ? 2 : 0 }}
      >
        <Text style={{ fontSize: subFs, lineHeight: lineH }}>
          <Text style={{ fontWeight: 'bold', color: intTheme.bodyInk }}>
            {it.name}:{' '}
          </Text>
          <Text style={{ color: intTheme.bodyInk }}>
            {it.keywords && it.keywords.length > 0 ? it.keywords.join(', ') : it.name}
          </Text>
        </Text>
      </View>
    )
  );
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
  const refCards = visibleRefs.map((rf, idx) =>
    tagPdfNode(
      pdfNodeKeys.item('references', rf.id),
      <View
        key={rf.id || idx}
        wrap={false}
        style={{
          width: refInSidebar ? '100%' : '48%',
          marginBottom: refInSidebar && idx < visibleRefs.length - 1 ? 8 : 0,
        }}
      >
        <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: refTheme.bodyInk }}>
          {rf.name}
        </Text>
        <Text style={{ fontSize: subFs, fontStyle: 'italic', color: refTheme.subInk }}>
          {[rf.position, rf.company].filter(Boolean).join(', ')}
        </Text>
        {(rf.email || rf.phone) && (
          <Text style={{ fontSize: 9, color: refTheme.subInk }}>
            {[rf.email, rf.phone].filter(Boolean).join(' · ')}
          </Text>
        )}
        {rf.description ? (
          <Text style={{ fontSize: 9, color: refTheme.bodyInk, marginTop: 1 }}>
            {rf.description}
          </Text>
        ) : null}
      </View>
    )
  );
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
