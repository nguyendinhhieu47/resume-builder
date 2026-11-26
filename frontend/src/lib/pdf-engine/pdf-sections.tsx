import React from 'react';
import { View, Text } from '@formepdf/react';
import type { CvContent, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import type { PdfPalette, ResumePdfLabels } from './pdf-theme';
import { BulletRows, SectionHeading } from './pdf-primitives';
import { pdfNodeKeys, tagPdfNode } from './page-map';

export interface BuildPdfSectionsInput {
  content: CvContent;
  tpl: string;
  isTwoCol: boolean;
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

export function buildResumePdfSections({
  content,
  tpl,
  isTwoCol,
  baseFs,
  subFs,
  sumFs,
  secFs,
  lineH,
  palette,
  labels,
}: BuildPdfSectionsInput): Record<ResumeSectionOrderKey, React.ReactNode> {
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

  const headingShared = {
    tpl,
    isTwoCol,
    secFs,
    secRule: palette.secRule,
    secTitleInk: palette.secTitleInk,
  };

  const summary = personalInfo.summary
    ? tagPdfNode(
        pdfNodeKeys.summary(),
        <View>
          {SectionHeading({ title: labels.summary || 'Summary', ...headingShared })}
          <Text
            style={{
              fontSize: sumFs,
              lineHeight: lineH,
              color: palette.bodyInk,
              textAlign: 'justify',
            }}
          >
            {personalInfo.summary}
          </Text>
        </View>
      )
    : null;

  const experience =
    visibleExp.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('experience'),
          <View>
            {SectionHeading({
              title: labels.experience || 'Work Experience',
              ...headingShared,
            })}
            {visibleExp.map((exp, idx) =>
              tagPdfNode(
                pdfNodeKeys.item('experience', exp.id),
                <View key={exp.id || idx} style={{ marginBottom: tpl === 'compact-dense' ? 5 : 7 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: palette.bodyInk }}>
                      {exp.position}
                    </Text>
                    <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: palette.bodyInk }}>
                      {exp.startDate} –{' '}
                      {exp.isCurrentRole ? presentLabel : exp.endDate || presentLabel}
                    </Text>
                  </View>
                  {(exp.company || exp.location) && (
                    <View
                      style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}
                    >
                      <Text style={{ fontSize: subFs, fontStyle: 'italic', color: palette.subInk }}>
                        {exp.company}
                      </Text>
                      <Text style={{ fontSize: subFs, fontStyle: 'italic', color: palette.subInk }}>
                        {exp.location || ''}
                      </Text>
                    </View>
                  )}
                  {BulletRows({
                    items: exp.highlights,
                    subFs,
                    lineH,
                    bodyInk: palette.bodyInk,
                  })}
                </View>
              )
            )}
          </View>
        )
      : null;

  const education =
    visibleEdu.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('education'),
          <View>
            {SectionHeading({ title: labels.education || 'Education', ...headingShared })}
            {visibleEdu.map((edu, idx) =>
              tagPdfNode(
                pdfNodeKeys.item('education', edu.id),
                <View key={edu.id || idx} style={{ marginBottom: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: palette.bodyInk }}>
                      {edu.degree}
                      {edu.field ? `, ${edu.field}` : ''}
                    </Text>
                    <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: palette.bodyInk }}>
                      {edu.startDate} – {edu.endDate || presentLabel}
                    </Text>
                  </View>
                  <View
                    style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}
                  >
                    <Text style={{ fontSize: subFs, fontStyle: 'italic', color: palette.subInk }}>
                      {edu.institution}
                    </Text>
                    {edu.gpa ? (
                      <Text style={{ fontSize: subFs, fontStyle: 'italic', color: palette.subInk }}>
                        GPA: {edu.gpa}
                      </Text>
                    ) : null}
                  </View>
                  {BulletRows({
                    items: edu.highlights,
                    subFs,
                    lineH,
                    bodyInk: palette.bodyInk,
                  })}
                </View>
              )
            )}
          </View>
        )
      : null;

  const skills =
    visibleSkills.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('skills'),
          <View>
            {SectionHeading({
              title: labels.skills || 'Skills & Competencies',
              ...headingShared,
            })}
            <View style={{ gap: 2.5 }}>
              {visibleSkills.map(({ skill: sk, entryId }) => {
                const kwText =
                  sk.keywords && sk.keywords.length > 0
                    ? sk.keywords.join(', ')
                    : sk.category || 'Competency';
                return tagPdfNode(
                  pdfNodeKeys.item('skills', entryId),
                  <Text key={entryId} style={{ fontSize: subFs, lineHeight: lineH }}>
                    <Text style={{ fontWeight: 'bold', color: palette.bodyInk }}>
                      {sk.name ? `${sk.name}: ` : ''}
                    </Text>
                    <Text style={{ color: palette.bodyInk }}>{kwText}</Text>
                  </Text>
                );
              })}
            </View>
          </View>
        )
      : null;

  const projects =
    visibleProjects.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('projects'),
          <View>
            {SectionHeading({ title: labels.projects || 'Key Projects', ...headingShared })}
            {visibleProjects.map((prj, idx) =>
              tagPdfNode(
                pdfNodeKeys.item('projects', prj.id),
                <View key={prj.id || idx} style={{ marginBottom: tpl === 'compact-dense' ? 5 : 7 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: palette.bodyInk }}>
                      {prj.name}
                    </Text>
                    {prj.url ? (
                      <Text style={{ fontSize: subFs, color: palette.subInk }}>{prj.url}</Text>
                    ) : null}
                  </View>
                  {prj.technologies && prj.technologies.length > 0 ? (
                    <Text
                      style={{
                        fontSize: subFs,
                        fontStyle: 'italic',
                        color: palette.subInk,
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
                        color: palette.bodyInk,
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
                    bodyInk: palette.bodyInk,
                  })}
                </View>
              )
            )}
          </View>
        )
      : null;

  const languages =
    visibleLangs.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('languages'),
          <View>
            {SectionHeading({ title: labels.languages || 'Languages', ...headingShared })}
            <View
              style={{
                flexDirection: isTwoCol ? 'column' : 'row',
                flexWrap: 'wrap',
                gap: isTwoCol ? 2.5 : 12,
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
                    <Text style={{ fontWeight: 'bold', color: palette.bodyInk }}>
                      {lg.language}:{' '}
                    </Text>
                    <Text style={{ color: palette.bodyInk }}>{detail}</Text>
                  </Text>
                );
              })}
            </View>
          </View>
        )
      : null;

  const certifications =
    visibleCerts.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('certifications'),
          <View>
            {SectionHeading({
              title: labels.certifications || 'Certifications',
              ...headingShared,
            })}
            {visibleCerts.map((c, idx) =>
              tagPdfNode(
                pdfNodeKeys.item('certifications', c.id),
                <View key={c.id || idx} style={{ marginBottom: 4.5 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: palette.bodyInk }}>
                      {c.title}
                    </Text>
                    {c.date ? (
                      <Text style={{ fontSize: subFs, fontWeight: 'bold', color: palette.bodyInk }}>
                        {c.date}
                      </Text>
                    ) : null}
                  </View>
                  {(c.issuer || c.description) && (
                    <View
                      style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}
                    >
                      <Text style={{ fontSize: subFs, fontStyle: 'italic', color: palette.subInk }}>
                        {c.issuer}
                      </Text>
                      {c.description ? (
                        <Text
                          style={{ fontSize: subFs, fontStyle: 'italic', color: palette.subInk }}
                        >
                          {c.description}
                        </Text>
                      ) : null}
                    </View>
                  )}
                </View>
              )
            )}
          </View>
        )
      : null;

  const awards =
    visibleAwards.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('awards'),
          <View>
            {SectionHeading({ title: labels.awards || 'Awards & Honors', ...headingShared })}
            {visibleAwards.map((a, idx) =>
              tagPdfNode(
                pdfNodeKeys.item('awards', a.id),
                <View key={a.id || idx} style={{ marginBottom: 4.5 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: palette.bodyInk }}>
                      {a.title}
                    </Text>
                    {a.date ? (
                      <Text style={{ fontSize: subFs, fontWeight: 'bold', color: palette.bodyInk }}>
                        {a.date}
                      </Text>
                    ) : null}
                  </View>
                  {(a.awarder || a.url) && (
                    <View
                      style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}
                    >
                      <Text style={{ fontSize: subFs, fontStyle: 'italic', color: palette.subInk }}>
                        {a.awarder}
                      </Text>
                      {a.url ? (
                        <Text
                          style={{ fontSize: subFs, fontStyle: 'italic', color: palette.subInk }}
                        >
                          {a.url}
                        </Text>
                      ) : null}
                    </View>
                  )}
                  {a.description ? (
                    <Text style={{ fontSize: sumFs, color: palette.bodyInk, marginTop: 1.5 }}>
                      {a.description}
                    </Text>
                  ) : null}
                </View>
              )
            )}
          </View>
        )
      : null;

  const volunteer =
    visibleVolunteer.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('volunteer'),
          <View>
            {SectionHeading({
              title: labels.volunteer || 'Volunteer Experience',
              ...headingShared,
            })}
            {visibleVolunteer.map((v, idx) =>
              tagPdfNode(
                pdfNodeKeys.item('volunteer', v.id),
                <View key={v.id || idx} style={{ marginBottom: 5 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: palette.bodyInk }}>
                      {v.position}
                    </Text>
                    <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: palette.bodyInk }}>
                      {v.startDate} – {v.isCurrentRole ? presentLabel : v.endDate || presentLabel}
                    </Text>
                  </View>
                  <View
                    style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}
                  >
                    <Text style={{ fontSize: subFs, fontStyle: 'italic', color: palette.subInk }}>
                      {v.organization}
                    </Text>
                    {v.location ? (
                      <Text style={{ fontSize: subFs, fontStyle: 'italic', color: palette.subInk }}>
                        {v.location}
                      </Text>
                    ) : null}
                  </View>
                  {BulletRows({
                    items: v.highlights,
                    subFs,
                    lineH,
                    bodyInk: palette.bodyInk,
                  })}
                </View>
              )
            )}
          </View>
        )
      : null;

  const interests =
    visibleInterests.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('interests'),
          <View>
            {SectionHeading({ title: labels.interests || 'Interests', ...headingShared })}
            <View style={{ gap: 2 }}>
              {visibleInterests.map((it, idx) =>
                tagPdfNode(
                  pdfNodeKeys.item('interests', it.id),
                  <Text key={it.id || idx} style={{ fontSize: subFs, lineHeight: lineH }}>
                    <Text style={{ fontWeight: 'bold', color: palette.bodyInk }}>
                      {it.name}:{' '}
                    </Text>
                    <Text style={{ color: palette.bodyInk }}>
                      {it.keywords && it.keywords.length > 0 ? it.keywords.join(', ') : it.name}
                    </Text>
                  </Text>
                )
              )}
            </View>
          </View>
        )
      : null;

  const references =
    visibleRefs.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('references'),
          <View>
            {SectionHeading({ title: labels.references || 'References', ...headingShared })}
            <View style={{ flexDirection: isTwoCol ? 'column' : 'row', flexWrap: 'wrap', gap: 10 }}>
              {visibleRefs.map((rf, idx) =>
                tagPdfNode(
                  pdfNodeKeys.item('references', rf.id),
                  <View key={rf.id || idx} style={{ width: isTwoCol ? '100%' : '48%' }}>
                    <Text style={{ fontSize: baseFs, fontWeight: 'bold', color: palette.bodyInk }}>
                      {rf.name}
                    </Text>
                    <Text style={{ fontSize: subFs, fontStyle: 'italic', color: palette.subInk }}>
                      {[rf.position, rf.company].filter(Boolean).join(', ')}
                    </Text>
                    {(rf.email || rf.phone) && (
                      <Text style={{ fontSize: 9, color: palette.subInk }}>
                        {[rf.email, rf.phone].filter(Boolean).join(' · ')}
                      </Text>
                    )}
                    {rf.description ? (
                      <Text style={{ fontSize: 9, color: palette.bodyInk, marginTop: 1 }}>
                        {rf.description}
                      </Text>
                    ) : null}
                  </View>
                )
              )}
            </View>
          </View>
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
