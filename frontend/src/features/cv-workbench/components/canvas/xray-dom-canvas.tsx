'use client';

/**
 * @file xray-dom-canvas.tsx
 * @description Interactive ATS X-Ray OCR Bounding-Box inspector (`Alt+X`).
 * Mounted strictly on-demand when `xrayMode === true` so zero offscreen DOM layout work runs during normal PDF editing.
 */

import React, { useRef, useState, useLayoutEffect, useId } from 'react';
import { ZoomIn, ZoomOut, Maximize2, FileText } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { CvDetail } from '@/contracts/cv.contract';
import { resolveDocumentLanguage } from '@/i18n/locales';
import { getDocumentPdfLabels } from '@/lib/pdf-engine/pdf-labels';
import { buildUniqueHeaderContacts } from '@/lib/resume-presets';
import {
  isSameSelection,
  skillEntryId,
  type EditorSelection,
} from '../../lib/editor-selection';
import { getTemplateById } from '../../lib/templates';
import styles from './a4-canvas.module.css';

interface XrayDomCanvasProps {
  cv: CvDetail;
  zoom: number;
  setZoom: (zoom: number) => void;
  selection?: EditorSelection | null;
  onSelect?: (selection: EditorSelection) => void;
}

interface CvBlock {
  id: string;
  type: string;
  isSectionHeader?: boolean;
  estimatedHeight: number;
  selectionTarget?: EditorSelection;
  render: () => React.ReactNode;
}

export function XrayDomCanvas({
  cv,
  zoom,
  setZoom,
  selection = null,
  onSelect,
}: XrayDomCanvasProps) {
  const { personalInfo, experience, education, skills, projects, certifications } = cv.content;
  const locale = useLocale();
  const tCanvas = useTranslations('workbench.canvas');
  const tSections = useTranslations('workbench.sections');
  const tBasics = useTranslations('workbench.basics');
  const tExperience = useTranslations('workbench.experience');
  const docLang = resolveDocumentLanguage(cv.designConfig?.documentLanguage, locale);
  const candidateFallback = getDocumentPdfLabels(docLang).candidateFallback;

  const currentTemplate = getTemplateById(cv.templateId);
  const effectiveFontCat = cv.designConfig?.fontFamily || currentTemplate.fontFamily;
  const templateFont =
    effectiveFontCat === 'mono'
      ? "'JetBrains Mono', 'Courier New', Courier, monospace"
      : effectiveFontCat === 'sans'
        ? "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif"
        : "'Times New Roman', Times, Georgia, serif";
  const effectiveFontSizePt =
    cv.designConfig?.fontSize ?? (currentTemplate.id === 'compact-dense' ? 9.5 : 10.5);
  const effectiveMarginPx = Math.round(
    (cv.designConfig?.marginMm ?? (currentTemplate.id === 'compact-dense' ? 12 : 16)) * 3.2
  );
  const customPrimaryColor = cv.designConfig?.primaryColor;
  const effectiveAccent = customPrimaryColor || currentTemplate.themeColor;
  const isTwoCol = currentTemplate.columns === 2;
  const sidebarRight = cv.designConfig?.sidebarPosition === 'right';
  const templateClass = styles[`template_${currentTemplate.id.replace(/-/g, '_')}`] || '';

  const measureRef = useRef<HTMLDivElement>(null);
  const [measuredHeights, setMeasuredHeights] = useState<Record<string, number>>({});
  const measureKey = useId();

  const visibleExperiences = (experience || []).filter((e) => !e.hidden);
  const visibleEducation = (education || []).filter((e) => !e.hidden);
  const visibleSkills = (skills || [])
    .map((s, origIdx) => ({ skill: s, entryId: skillEntryId(s, origIdx) }))
    .filter(({ skill: s }) => !s.hidden && (s.keywords?.length || s.name));
  const visibleProjects = (projects || []).filter((p) => !p.hidden);
  const visibleCertifications = (certifications || []).filter((c) => !c.hidden);
  const visibleAwards = (cv.content.awards || []).filter((a) => !a.hidden && a.title);
  const visibleVolunteer = (cv.content.volunteer || []).filter(
    (v) => !v.hidden && (v.position || v.organization)
  );
  const visibleInterests = (cv.content.interests || []).filter(
    (i) => !i.hidden && (i.name || i.keywords?.length)
  );
  const visibleReferences = (cv.content.references || []).filter(
    (r) => !r.hidden && (r.name || r.company)
  );

  const allBlocks: CvBlock[] = [];

  allBlocks.push({
    id: 'block_header',
    type: 'header',
    estimatedHeight: 110,
    selectionTarget: { kind: 'header' },
    render: () => (
      <header className={`${styles.cvHeader} ${styles.xrayBoundingBox}`}>
        <span className={styles.xrayCoordinateTag}>[TOKEN: HEADER_BLOCK]</span>
        <h1 className={styles.cvFullName}>{personalInfo.fullName || candidateFallback}</h1>
        {personalInfo.title ? <div className={styles.cvRoleTitle}>{personalInfo.title}</div> : null}
        <div className={styles.cvContactRow}>
          {buildUniqueHeaderContacts(cv.content).map((item, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span className={styles.cvContactSeparator}>•</span>}
              <span className={styles.cvContactItem}>{item}</span>
            </React.Fragment>
          ))}
        </div>
      </header>
    ),
  });

  if (personalInfo.summary?.trim()) {
    allBlocks.push({
      id: 'block_summary',
      type: 'summary',
      estimatedHeight: 75,
      selectionTarget: { kind: 'header' },
      render: () => (
        <section className={`${styles.cvSection} ${styles.xrayBoundingBox}`}>
          <span className={styles.xrayCoordinateTag}>[TOKEN: SUMMARY]</span>
          <div className={styles.cvSectionHeader}>{tSections('basics')}</div>
          <p className={styles.cvSummaryText}>{personalInfo.summary}</p>
        </section>
      ),
    });
  }

  if (personalInfo.objective?.trim()) {
    allBlocks.push({
      id: 'block_objective',
      type: 'objective',
      estimatedHeight: 65,
      selectionTarget: { kind: 'header' },
      render: () => (
        <section className={`${styles.cvSection} ${styles.xrayBoundingBox}`}>
          <span className={styles.xrayCoordinateTag}>[TOKEN: OBJECTIVE]</span>
          <div className={styles.cvSectionHeader}>{tBasics('objectiveLabel')}</div>
          <p className={styles.cvSummaryText}>{personalInfo.objective}</p>
        </section>
      ),
    });
  }

  if (visibleExperiences.length > 0) {
    allBlocks.push({
      id: 'exp_header',
      type: 'experience_header',
      isSectionHeader: true,
      estimatedHeight: 35,
      render: () => (
        <div className={styles.cvSection} style={{ marginBottom: 0 }}>
          <span className={styles.xrayCoordinateTag}>[TOKEN: WORK_EXPERIENCE]</span>
          <div className={styles.cvSectionHeader}>{tSections('experience')}</div>
        </div>
      ),
    });
    visibleExperiences.forEach((exp, idx) => {
      allBlocks.push({
        id: `exp_entry_${exp.id || idx}`,
        type: 'experience_entry',
        estimatedHeight: 130,
        selectionTarget: { kind: 'item', sectionId: 'experience', itemId: exp.id },
        render: () => (
          <div className={styles.cvSectionContent}>
            <div className={styles.cvEntry}>
              <div className={styles.cvEntryTopRow}>
                <span>{exp.position}</span>
                <span>
                  {exp.startDate} –{' '}
                  {exp.isCurrentRole ? tExperience('present') : exp.endDate || tExperience('present')}
                </span>
              </div>
              <div className={styles.cvEntrySubRow}>
                <span>{exp.company}</span>
                <span>{exp.location}</span>
              </div>
              {exp.highlights?.length ? (
                <ul className={styles.cvBulletList}>
                  {exp.highlights.map((h, i) => (h.trim() ? <li key={i}>{h}</li> : null))}
                </ul>
              ) : null}
            </div>
          </div>
        ),
      });
    });
  }

  if (visibleEducation.length > 0) {
    allBlocks.push({
      id: 'edu_header',
      type: 'education_header',
      isSectionHeader: true,
      estimatedHeight: 35,
      render: () => (
        <div className={styles.cvSection} style={{ marginBottom: 0 }}>
          <span className={styles.xrayCoordinateTag}>[TOKEN: EDUCATION]</span>
          <div className={styles.cvSectionHeader}>{tSections('education')}</div>
        </div>
      ),
    });
    visibleEducation.forEach((edu, idx) => {
      allBlocks.push({
        id: `edu_entry_${edu.id || idx}`,
        type: 'education_entry',
        estimatedHeight: 90,
        selectionTarget: { kind: 'item', sectionId: 'education', itemId: edu.id },
        render: () => (
          <div className={styles.cvSectionContent}>
            <div className={styles.cvEntry}>
              <div className={styles.cvEntryTopRow}>
                <span>
                  {edu.degree}
                  {edu.field ? `, ${edu.field}` : ''}
                </span>
                <span>
                  {edu.startDate} – {edu.endDate || tExperience('present')}
                </span>
              </div>
              <div className={styles.cvEntrySubRow}>
                <span>{edu.institution}</span>
                {edu.gpa ? <span>GPA: {edu.gpa}</span> : null}
              </div>
            </div>
          </div>
        ),
      });
    });
  }

  if (visibleSkills.length > 0) {
    allBlocks.push({
      id: 'skills_section',
      type: 'skills',
      estimatedHeight: 160,
      selectionTarget: { kind: 'section', sectionId: 'skills' },
      render: () => (
        <section className={`${styles.cvSection} ${styles.xrayBoundingBox}`}>
          <span className={styles.xrayCoordinateTag}>[TOKEN: SKILLS]</span>
          <div className={styles.cvSectionHeader}>{tSections('skills')}</div>
          <div className={styles.cvSectionContent}>
            <div className={styles.cvSkillsList}>
              {visibleSkills.map(({ skill: s, entryId }) => (
                <div key={entryId} className={styles.cvSkillRow}>
                  <strong className={styles.cvSkillLabel}>{s.name}: </strong>
                  <span className={styles.cvSkillKeywords}>
                    {s.keywords?.length ? s.keywords.join(', ') : s.category || 'Competency'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ),
    });
  }

  if (visibleProjects.length > 0) {
    allBlocks.push({
      id: 'proj_header',
      type: 'projects_header',
      isSectionHeader: true,
      estimatedHeight: 35,
      render: () => (
        <div className={styles.cvSection} style={{ marginBottom: 0 }}>
          <span className={styles.xrayCoordinateTag}>[TOKEN: PROJECTS]</span>
          <div className={styles.cvSectionHeader}>{tSections('projects')}</div>
        </div>
      ),
    });
    visibleProjects.forEach((p, idx) => {
      allBlocks.push({
        id: `proj_entry_${p.id || idx}`,
        type: 'projects_entry',
        estimatedHeight: 130,
        selectionTarget: { kind: 'item', sectionId: 'projects', itemId: p.id },
        render: () => (
          <div className={styles.cvSectionContent}>
            <div className={styles.cvEntry}>
              <div className={styles.cvEntryTopRow}>
                <span>{p.name}</span>
                {p.url ? <span>{p.url}</span> : null}
              </div>
              {p.technologies?.length ? (
                <div className={styles.cvEntrySubRow}>
                  <span>
                    {tCanvas('technologies')} {p.technologies.join(', ')}
                  </span>
                </div>
              ) : null}
              {p.description ? (
                <p className={styles.cvSummaryText} style={{ margin: '3px 0 4px 0' }}>
                  {p.description}
                </p>
              ) : null}
              {p.highlights?.length ? (
                <ul className={styles.cvBulletList}>
                  {p.highlights.map((h, i) => (h.trim() ? <li key={i}>{h}</li> : null))}
                </ul>
              ) : null}
            </div>
          </div>
        ),
      });
    });
  }

  if (visibleCertifications.length > 0) {
    allBlocks.push({
      id: 'cert_header',
      type: 'certifications_header',
      isSectionHeader: true,
      estimatedHeight: 35,
      render: () => (
        <div className={styles.cvSection} style={{ marginBottom: 0 }}>
          <span className={styles.xrayCoordinateTag}>[TOKEN: CERTIFICATIONS]</span>
          <div className={styles.cvSectionHeader}>{tSections('certifications')}</div>
        </div>
      ),
    });
    visibleCertifications.forEach((c, idx) => {
      allBlocks.push({
        id: `cert_entry_${c.id || idx}`,
        type: 'certifications_entry',
        estimatedHeight: 70,
        selectionTarget: { kind: 'item', sectionId: 'certifications', itemId: c.id },
        render: () => (
          <div className={styles.cvSectionContent}>
            <div className={styles.cvEntry}>
              <div className={styles.cvEntryTopRow}>
                <span>{c.title}</span>
                {c.date ? <span>{c.date}</span> : null}
              </div>
              <div className={styles.cvEntrySubRow}>
                <span>{c.issuer}</span>
                {c.description ? <span>{c.description}</span> : null}
              </div>
            </div>
          </div>
        ),
      });
    });
  }

  if (visibleAwards.length > 0) {
    allBlocks.push({
      id: 'awards_header',
      type: 'awards_header',
      isSectionHeader: true,
      estimatedHeight: 35,
      render: () => (
        <div className={styles.cvSection} style={{ marginBottom: 0 }}>
          <span className={styles.xrayCoordinateTag}>[TOKEN: AWARDS]</span>
          <div className={styles.cvSectionHeader}>{tSections('awards')}</div>
        </div>
      ),
    });
    visibleAwards.forEach((a, idx) => {
      allBlocks.push({
        id: `award_entry_${a.id || idx}`,
        type: 'awards_entry',
        estimatedHeight: 65,
        selectionTarget: { kind: 'item', sectionId: 'awards', itemId: a.id },
        render: () => (
          <div className={styles.cvSectionContent}>
            <div className={styles.cvEntry}>
              <div className={styles.cvEntryTopRow}>
                <span>{a.title}</span>
                {a.date ? <span>{a.date}</span> : null}
              </div>
              <div className={styles.cvEntrySubRow}>
                <span>{a.awarder}</span>
                {a.url ? <span>{a.url}</span> : null}
              </div>
            </div>
          </div>
        ),
      });
    });
  }

  if (visibleVolunteer.length > 0) {
    allBlocks.push({
      id: 'volunteer_header',
      type: 'volunteer_header',
      isSectionHeader: true,
      estimatedHeight: 35,
      render: () => (
        <div className={styles.cvSection} style={{ marginBottom: 0 }}>
          <span className={styles.xrayCoordinateTag}>[TOKEN: VOLUNTEER]</span>
          <div className={styles.cvSectionHeader}>{tSections('volunteer')}</div>
        </div>
      ),
    });
    visibleVolunteer.forEach((v, idx) => {
      allBlocks.push({
        id: `volunteer_entry_${v.id || idx}`,
        type: 'volunteer_entry',
        estimatedHeight: 85,
        selectionTarget: { kind: 'item', sectionId: 'volunteer', itemId: v.id },
        render: () => (
          <div className={styles.cvSectionContent}>
            <div className={styles.cvEntry}>
              <div className={styles.cvEntryTopRow}>
                <span>{v.position}</span>
                <span>
                  {v.startDate} –{' '}
                  {v.isCurrentRole ? tExperience('present') : v.endDate || tExperience('present')}
                </span>
              </div>
              <div className={styles.cvEntrySubRow}>
                <span>{v.organization}</span>
                {v.location ? <span>{v.location}</span> : null}
              </div>
            </div>
          </div>
        ),
      });
    });
  }

  if (visibleInterests.length > 0) {
    allBlocks.push({
      id: 'interests_section',
      type: 'interests',
      estimatedHeight: 90,
      selectionTarget: { kind: 'section', sectionId: 'interests' },
      render: () => (
        <section className={`${styles.cvSection} ${styles.xrayBoundingBox}`}>
          <span className={styles.xrayCoordinateTag}>[TOKEN: INTERESTS]</span>
          <div className={styles.cvSectionHeader}>{tSections('interests')}</div>
          <div className={styles.cvSectionContent}>
            <div className={styles.cvSkillsList}>
              {visibleInterests.map((item, idx) => (
                <div key={idx} className={styles.cvSkillRow}>
                  <strong className={styles.cvSkillLabel}>{item.name}: </strong>
                  <span className={styles.cvSkillKeywords}>
                    {item.keywords?.length ? item.keywords.join(', ') : item.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ),
    });
  }

  if (visibleReferences.length > 0) {
    allBlocks.push({
      id: 'references_section',
      type: 'references',
      estimatedHeight: 85,
      selectionTarget: { kind: 'section', sectionId: 'references' },
      render: () => (
        <section className={`${styles.cvSection} ${styles.xrayBoundingBox}`}>
          <span className={styles.xrayCoordinateTag}>[TOKEN: REFERENCES]</span>
          <div className={styles.cvSectionHeader}>{tSections('references')}</div>
          <div className={styles.cvSectionContent}>
            {visibleReferences.map((ref, idx) => (
              <div key={ref.id || idx} className={styles.cvEntry}>
                <div className={styles.cvEntryTopRow}>
                  <span>{ref.name}</span>
                </div>
                <div className={styles.cvEntrySubRow}>
                  <span>
                    {ref.position}, {ref.company}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ),
    });
  }

  useLayoutEffect(() => {
    if (!measureRef.current) return;
    const heights: Record<string, number> = {};
    measureRef.current.querySelectorAll('[data-measure-id]').forEach((el) => {
      const id = el.getAttribute('data-measure-id');
      if (id) {
        heights[id] = (el as HTMLElement).offsetHeight;
      }
    });
    setMeasuredHeights(heights);
  }, [cv]);

  const pages: CvBlock[][] = [[]];
  let currentPageH = 0;
  let pageIdx = 0;

  for (let i = 0; i < allBlocks.length; i++) {
    const block = allBlocks[i];
    const maxPageH = pageIdx === 0 ? 980 : 945;
    const blockH = measuredHeights[block.id] || block.estimatedHeight;
    const nextBlock = allBlocks[i + 1];
    const nextH = nextBlock ? measuredHeights[nextBlock.id] || nextBlock.estimatedHeight : 0;
    const neededH = block.isSectionHeader ? blockH + Math.min(nextH, 110) : blockH;

    if (currentPageH + neededH > maxPageH && pages[pageIdx].length > 0) {
      pages.push([block]);
      pageIdx++;
      currentPageH = blockH;
    } else {
      pages[pageIdx].push(block);
      currentPageH += blockH;
    }
  }

  const renderInteractiveBlock = (block: CvBlock) => {
    const target = block.selectionTarget;
    if (!target || !onSelect) {
      return <React.Fragment key={block.id}>{block.render()}</React.Fragment>;
    }
    const isFocused =
      isSameSelection(selection, target) ||
      (target.kind === 'section' &&
        selection?.kind === 'item' &&
        selection.sectionId === target.sectionId) ||
      (selection?.kind === 'section' &&
        target.kind === 'item' &&
        selection.sectionId === target.sectionId);
    return (
      <div
        key={block.id}
        onClick={() => onSelect(target)}
        style={{
          cursor: 'pointer',
          borderRadius: '4px',
          outline: isFocused ? '2px solid #09090b' : '1px solid transparent',
          outlineOffset: '2px',
          backgroundColor: isFocused ? 'rgba(9, 9, 11, 0.04)' : undefined,
        }}
      >
        {block.render()}
      </div>
    );
  };

  return (
    <div className={styles.canvasViewport}>
      <div
        key={measureKey}
        ref={measureRef}
        style={{
          position: 'absolute',
          top: -99999,
          left: -99999,
          width: '794px',
          padding: currentTemplate.id === 'compact-dense' ? '34px 38px' : '48px',
          boxSizing: 'border-box',
          visibility: 'hidden',
          pointerEvents: 'none',
          fontFamily: templateFont,
          fontSize: '10.5pt',
          lineHeight: currentTemplate.id === 'compact-dense' ? 1.25 : 1.35,
        }}
      >
        {allBlocks.map((b) => (
          <div key={b.id} data-measure-id={b.id}>
            {b.render()}
          </div>
        ))}
      </div>

      <div className={styles.floatingControls}>
        <div className={styles.pageIndicator} title={tCanvas('pagesTitle', { total: pages.length })}>
          <FileText size={13} />
          <span>{tCanvas('pageIndicator', { current: 1, total: pages.length })}</span>
        </div>

        <div style={{ width: '1px', height: '16px', backgroundColor: 'var(--border-secondary)', margin: '0 2px' }} />

        <button
          type="button"
          className={styles.zoomBtn}
          onClick={() => setZoom(Math.max(zoom - 0.1, 0.5))}
          title={tCanvas('zoomOut')}
        >
          <ZoomOut size={14} />
        </button>
        <span className={styles.zoomValue}>{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          className={styles.zoomBtn}
          onClick={() => setZoom(Math.min(zoom + 0.1, 1.6))}
          title={tCanvas('zoomIn')}
        >
          <ZoomIn size={14} />
        </button>
        <button
          type="button"
          className={styles.zoomBtn}
          onClick={() => setZoom(1.0)}
          title={tCanvas('resetZoom')}
        >
          <Maximize2 size={13} />
        </button>
      </div>

      <div id="cv-print-sheet" className={styles.pagesContainer} style={{ transform: `scale(${zoom})` }}>
        {pages.map((pageBlocks, pIdx) => {
          const sidebarTypes = new Set([
            'skills',
            'certifications_header',
            'certifications_entry',
            'awards_header',
            'awards_entry',
            'interests',
          ]);
          const headerBlocks = pageBlocks.filter((b) => b.type === 'header');
          const sidebarBlocks = pageBlocks.filter((b) => sidebarTypes.has(b.type));
          const mainBlocks = pageBlocks.filter((b) => b.type !== 'header' && !sidebarTypes.has(b.type));

          return (
            <div
              key={pIdx}
              className={`${styles.a4Page} ${templateClass} ${customPrimaryColor ? styles.customAccentActive : ''} ${styles.xrayPage}`}
              style={{
                fontFamily: templateFont,
                fontSize: `${effectiveFontSizePt}pt`,
                padding: `${effectiveMarginPx}px`,
                ['--cv-accent' as string]: effectiveAccent,
                marginBottom: pIdx < pages.length - 1 ? '32px' : '0',
              }}
            >
              {pIdx > 0 && (
                <div className={styles.runningHeader}>
                  <span>{personalInfo.fullName || 'Candidate'}</span>
                  <span>
                    {tCanvas('curriculumVitae')} — Page {pIdx + 1}
                  </span>
                </div>
              )}

              <div className={styles.pageContent}>
                {isTwoCol ? (
                  <>
                    {headerBlocks.map((b) => renderInteractiveBlock(b))}
                    <div className={sidebarRight ? styles.twoColGridRight : styles.twoColGrid}>
                      {sidebarRight ? (
                        <>
                          <div>
                            {mainBlocks.map((b) => renderInteractiveBlock(b))}
                          </div>
                          <div>
                            {sidebarBlocks.map((b) => renderInteractiveBlock(b))}
                          </div>
                        </>
                      ) : (
                        <>
                          <div>
                            {sidebarBlocks.map((b) => renderInteractiveBlock(b))}
                          </div>
                          <div>
                            {mainBlocks.map((b) => renderInteractiveBlock(b))}
                          </div>
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  pageBlocks.map((block) => renderInteractiveBlock(block))
                )}
              </div>

              <footer className={styles.cvPageNumberFooter}>
                <span>
                  {personalInfo.fullName || 'Candidate'} — {tCanvas('confidentialResume')}
                </span>
                <span>
                  {currentTemplate.name} · Page {pIdx + 1} of {pages.length}
                </span>
              </footer>
            </div>
          );
        })}
      </div>
    </div>
  );
}
