import React from 'react';
import { View, Text } from '@formepdf/react';
import type { CvContent, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import { pdfNodeKeys, tagPdfNode } from './page-map';
import {
  BulletRows,
  SectionHeading,
  renderSkillPills,
  renderTimelineEntry,
} from './pdf-primitives';
import type { PdfPalette, ResumePdfLabels } from './pdf-theme';
import { isLightHex, mixHex, type TemplateStyleSpec } from './template-specs';

export interface BuildPdfSectionsInput {
  content: CvContent;
  spec: TemplateStyleSpec;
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
    };
  }

  return {
    bodyInk: sInk,
    subInk: sSub,
    secTitleInk: isSolid ? palette.secTitleInk : palette.secTitleInk,
    secRule: spec.isDarkPaper ? palette.secRule : palette.secRule,
    pillBg: isSolid ? palette.accentSoft : palette.pillBg,
    pillInk: isSolid ? sInk : palette.pillInk,
  };
}

export function buildResumePdfSections({
  content,
  spec,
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
    body: React.ReactNode
  ): React.ReactElement => {
    const theme = resolveSectionTheme(key, spec, palette, sidebarKeys);
    const inSidebar = isTwoCol && sidebarKeys.has(key);

    if (spec.layoutMode === 'labeled-rows') {
      return (
        <View
          style={{
            flexDirection: 'row',
            gap: 12,
            borderTopWidth: 0.9,
            borderColor: theme.secRule,
            paddingTop: 6,
            marginTop: 7,
          }}
        >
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
          <View style={{ width: '75%' }}>{body}</View>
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
      return (
        <View>
          {heading}
          <View
            style={{
              borderWidth: 0.75,
              borderColor: theme.secRule,
              padding: 6,
            }}
          >
            {body}
          </View>
        </View>
      );
    }

    if (spec.sectionDecoration === 'card' && !inSidebar) {
      const isBrutalist = tpl === 'brutalist-mono';
      return (
        <View
          style={{
            borderWidth: isBrutalist ? 1.5 : 0.85,
            borderColor: theme.secRule,
            borderRadius: isBrutalist ? 0 : 4,
            padding: 8,
            marginTop: 7,
          }}
        >
          {heading}
          {body}
        </View>
      );
    }

    return (
      <View>
        {heading}
        {body}
      </View>
    );
  };

  const summaryTheme = resolveSectionTheme('summary', spec, palette, sidebarKeys);
  const renderNarrativeBlock = (title: string, text: string): React.ReactElement => {
    if (spec.summaryStyle === 'standfirst') {
      return (
        <View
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

    if (spec.summaryStyle === 'tinted-card') {
      return wrapSection(
        'summary',
        title,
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
            {text}
          </Text>
        </View>
      );
    }

    if (spec.summaryStyle === 'left-quote') {
      return wrapSection(
        'summary',
        title,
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
            {text}
          </Text>
        </View>
      );
    }

    return wrapSection(
      'summary',
      title,
      <Text
        style={{
          fontSize: sumFs,
          lineHeight: lineH,
          color: summaryTheme.bodyInk,
          textAlign: 'justify',
        }}
      >
        {text}
      </Text>
    );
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
  const experience =
    visibleExp.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('experience'),
          wrapSection(
            'experience',
            labels.experience || 'Work Experience',
            visibleExp.map((exp, idx) => {
              const card = (
                <View
                  key={exp.id || idx}
                  style={{
                    marginBottom: useTimeline ? 0 : isCompact ? 5 : 7,
                  }}
                >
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
                  {BulletRows({
                    items: exp.highlights,
                    subFs,
                    lineH,
                    bodyInk: expTheme.bodyInk,
                  })}
                </View>
              );

              return tagPdfNode(
                pdfNodeKeys.item('experience', exp.id),
                useTimeline
                  ? renderTimelineEntry({
                      children: card,
                      accent: expTheme.secTitleInk,
                      marginBottom: isCompact ? 5 : 7,
                    })
                  : card
              );
            })
          )
        )
      : null;

  const eduTheme = resolveSectionTheme('education', spec, palette, sidebarKeys);
  const eduInSidebar = isTwoCol && sidebarKeys.has('education');
  const education =
    visibleEdu.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('education'),
          wrapSection(
            'education',
            labels.education || 'Education',
            visibleEdu.map((edu, idx) => {
              const card = (
                <View key={edu.id || idx} style={{ marginBottom: useTimeline ? 0 : 6 }}>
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
                  {BulletRows({
                    items: edu.highlights,
                    subFs,
                    lineH,
                    bodyInk: eduTheme.bodyInk,
                  })}
                </View>
              );

              return tagPdfNode(
                pdfNodeKeys.item('education', edu.id),
                useTimeline && !eduInSidebar
                  ? renderTimelineEntry({
                      children: card,
                      accent: eduTheme.secTitleInk,
                      marginBottom: 6,
                    })
                  : card
              );
            })
          )
        )
      : null;

  const skillTheme = resolveSectionTheme('skills', spec, palette, sidebarKeys);
  const skillInSidebar = isTwoCol && sidebarKeys.has('skills');
  const skills =
    visibleSkills.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('skills'),
          wrapSection(
            'skills',
            labels.skills || 'Skills & Competencies',
            <View
              style={
                spec.skillStyle === 'compact-grid' && !skillInSidebar
                  ? { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }
                  : { gap: spec.skillStyle === 'pills' ? 5 : 2.5 }
              }
            >
              {visibleSkills.map(({ skill: sk, entryId }) => {
                const kwList =
                  sk.keywords && sk.keywords.length > 0
                    ? sk.keywords
                    : [sk.category || 'Competency'];

                if (spec.skillStyle === 'pills') {
                  return tagPdfNode(
                    pdfNodeKeys.item('skills', entryId),
                    <View key={entryId} style={{ marginBottom: 1.5 }}>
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
                      {renderSkillPills({
                        items: kwList,
                        subFs,
                        bg: skillTheme.pillBg,
                        ink: skillTheme.pillInk,
                      })}
                    </View>
                  );
                }

                return tagPdfNode(
                  pdfNodeKeys.item('skills', entryId),
                  <Text
                    key={entryId}
                    style={{
                      fontSize: subFs,
                      lineHeight: lineH,
                      ...(spec.skillStyle === 'compact-grid' && !skillInSidebar
                        ? { width: '48%' }
                        : {}),
                    }}
                  >
                    <Text style={{ fontWeight: 'bold', color: skillTheme.bodyInk }}>
                      {sk.name ? `${sk.name}: ` : ''}
                    </Text>
                    <Text style={{ color: skillTheme.bodyInk }}>{kwList.join(', ')}</Text>
                  </Text>
                );
              })}
            </View>
          )
        )
      : null;

  const projTheme = resolveSectionTheme('projects', spec, palette, sidebarKeys);
  const projects =
    visibleProjects.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('projects'),
          wrapSection(
            'projects',
            labels.projects || 'Key Projects',
            visibleProjects.map((prj, idx) => {
              const card = (
                <View
                  key={prj.id || idx}
                  style={{ marginBottom: useTimeline ? 0 : isCompact ? 5 : 7 }}
                >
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
                  {BulletRows({
                    items: prj.highlights,
                    subFs,
                    lineH,
                    bodyInk: projTheme.bodyInk,
                  })}
                </View>
              );

              return tagPdfNode(
                pdfNodeKeys.item('projects', prj.id),
                useTimeline
                  ? renderTimelineEntry({
                      children: card,
                      accent: projTheme.secTitleInk,
                      marginBottom: isCompact ? 5 : 7,
                    })
                  : card
              );
            })
          )
        )
      : null;

  const langTheme = resolveSectionTheme('languages', spec, palette, sidebarKeys);
  const langInSidebar = isTwoCol && sidebarKeys.has('languages');
  const languages =
    visibleLangs.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('languages'),
          wrapSection(
            'languages',
            labels.languages || 'Languages',
            <View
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
          )
        )
      : null;

  const certTheme = resolveSectionTheme('certifications', spec, palette, sidebarKeys);
  const certifications =
    visibleCerts.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('certifications'),
          wrapSection(
            'certifications',
            labels.certifications || 'Certifications',
            visibleCerts.map((c, idx) =>
              tagPdfNode(
                pdfNodeKeys.item('certifications', c.id),
                <View key={c.id || idx} style={{ marginBottom: 4.5 }}>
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
                    <View
                      style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}
                    >
                      <Text style={{ fontSize: subFs, fontStyle: 'italic', color: certTheme.subInk }}>
                        {c.issuer}
                      </Text>
                      {c.description ? (
                        <Text
                          style={{ fontSize: subFs, fontStyle: 'italic', color: certTheme.subInk }}
                        >
                          {c.description}
                        </Text>
                      ) : null}
                    </View>
                  )}
                </View>
              )
            )
          )
        )
      : null;

  const awardTheme = resolveSectionTheme('awards', spec, palette, sidebarKeys);
  const awards =
    visibleAwards.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('awards'),
          wrapSection(
            'awards',
            labels.awards || 'Awards & Honors',
            visibleAwards.map((a, idx) =>
              tagPdfNode(
                pdfNodeKeys.item('awards', a.id),
                <View key={a.id || idx} style={{ marginBottom: 4.5 }}>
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
                      <Text
                        style={{ fontSize: subFs, fontWeight: 'bold', color: awardTheme.bodyInk }}
                      >
                        {a.date}
                      </Text>
                    ) : null}
                  </View>
                  {(a.awarder || a.url) && (
                    <View
                      style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}
                    >
                      <Text
                        style={{ fontSize: subFs, fontStyle: 'italic', color: awardTheme.subInk }}
                      >
                        {a.awarder}
                      </Text>
                      {a.url ? (
                        <Text
                          style={{ fontSize: subFs, fontStyle: 'italic', color: awardTheme.subInk }}
                        >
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
            )
          )
        )
      : null;

  const volTheme = resolveSectionTheme('volunteer', spec, palette, sidebarKeys);
  const volunteer =
    visibleVolunteer.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('volunteer'),
          wrapSection(
            'volunteer',
            labels.volunteer || 'Volunteer Experience',
            visibleVolunteer.map((v, idx) => {
              const card = (
                <View key={v.id || idx} style={{ marginBottom: useTimeline ? 0 : 5 }}>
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
                  {BulletRows({
                    items: v.highlights,
                    subFs,
                    lineH,
                    bodyInk: volTheme.bodyInk,
                  })}
                </View>
              );

              return tagPdfNode(
                pdfNodeKeys.item('volunteer', v.id),
                useTimeline
                  ? renderTimelineEntry({
                      children: card,
                      accent: volTheme.secTitleInk,
                      marginBottom: 5,
                    })
                  : card
              );
            })
          )
        )
      : null;

  const intTheme = resolveSectionTheme('interests', spec, palette, sidebarKeys);
  const interests =
    visibleInterests.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('interests'),
          wrapSection(
            'interests',
            labels.interests || 'Interests',
            <View style={{ gap: 2 }}>
              {visibleInterests.map((it, idx) =>
                tagPdfNode(
                  pdfNodeKeys.item('interests', it.id),
                  <Text key={it.id || idx} style={{ fontSize: subFs, lineHeight: lineH }}>
                    <Text style={{ fontWeight: 'bold', color: intTheme.bodyInk }}>
                      {it.name}:{' '}
                    </Text>
                    <Text style={{ color: intTheme.bodyInk }}>
                      {it.keywords && it.keywords.length > 0 ? it.keywords.join(', ') : it.name}
                    </Text>
                  </Text>
                )
              )}
            </View>
          )
        )
      : null;

  const refTheme = resolveSectionTheme('references', spec, palette, sidebarKeys);
  const refInSidebar = isTwoCol && sidebarKeys.has('references');
  const references =
    visibleRefs.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('references'),
          wrapSection(
            'references',
            labels.references || 'References',
            <View
              style={{
                flexDirection: refInSidebar ? 'column' : 'row',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              {visibleRefs.map((rf, idx) =>
                tagPdfNode(
                  pdfNodeKeys.item('references', rf.id),
                  <View key={rf.id || idx} style={{ width: refInSidebar ? '100%' : '48%' }}>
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
              )}
            </View>
          )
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
