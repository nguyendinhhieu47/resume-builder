/**
 * @file a4-canvas-preview.tsx
 * @description Live Resume Preview orchestrator resolving Industry Preset + custom section titles
 * for 100% pixel-identical `@formepdf` WASM `<PdfLiveCanvas>`, interactive `<PdfPageOverlay>`,
 * and on-demand `<XrayDomCanvas>`.
 */

'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { PdfLiveCanvas } from '@/components/pdf-live-canvas';
import {
  generateResumePdfWithPageMap,
  type PageMap,
} from '@/lib/pdf-engine/resume-pdf-document';
import { isDarkPaperTemplate } from '@/lib/pdf-engine/pdf-theme';
import { getIndustryCopy, resolveSectionHeading } from '@/lib/resume-presets';
import type { BuilderViewMode, UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import type { EditorSelection } from '../../lib/editor-selection';
import { getTemplateById } from '../../lib/templates';
import { PdfPageOverlay } from './pdf-page-overlay';
import { XrayDomCanvas } from './xray-dom-canvas';

interface A4CanvasPreviewProps {
  builder: Pick<UseCvBuilderReturn, 'cv' | 'zoom' | 'setZoom' | 'xrayMode'> & {
    hoveredTemplateId?: string | null;
    selection?: EditorSelection | null;
    setSelection?: (selection: EditorSelection | null) => void;
    viewMode?: BuilderViewMode;
  };
}

export function A4CanvasPreview({ builder }: A4CanvasPreviewProps) {
  const {
    cv: baseCv,
    zoom,
    setZoom,
    xrayMode,
    hoveredTemplateId,
    selection = null,
    setSelection,
    viewMode,
  } = builder;

  const cv = useMemo(
    () => (hoveredTemplateId ? { ...baseCv, templateId: hoveredTemplateId } : baseCv),
    [baseCv, hoveredTemplateId]
  );

  const locale = useLocale();
  const tCanvas = useTranslations('workbench.canvas');
  const tSections = useTranslations('workbench.sections');
  const tBasics = useTranslations('workbench.basics');
  const tExperience = useTranslations('workbench.experience');

  const currentTemplate = getTemplateById(cv.templateId);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pageMap, setPageMap] = useState<PageMap | null>(null);
  const [isRenderingPdf, setIsRenderingPdf] = useState<boolean>(false);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const pdfLabels = useMemo(() => {
    const design = cv.designConfig;
    const industryCopy = getIndustryCopy(design?.industry, locale);
    return {
      templateName: currentTemplate.name,
      summary: resolveSectionHeading('summary', design, tSections('basics'), locale),
      objective: tBasics('objectiveLabel'),
      experience: resolveSectionHeading('experience', design, tSections('experience'), locale),
      education: resolveSectionHeading('education', design, tSections('education'), locale),
      skills: resolveSectionHeading('skills', design, tSections('skills'), locale),
      projects: resolveSectionHeading('projects', design, tSections('projects'), locale),
      languages: resolveSectionHeading('languages', design, tSections('languages'), locale),
      certifications: resolveSectionHeading(
        'certifications',
        design,
        tSections('certifications'),
        locale
      ),
      awards: resolveSectionHeading('awards', design, tSections('awards'), locale),
      volunteer: resolveSectionHeading('volunteer', design, tSections('volunteer'), locale),
      interests: resolveSectionHeading('interests', design, tSections('interests'), locale),
      references: resolveSectionHeading('references', design, tSections('references'), locale),
      present: tExperience('present'),
      technologies: `${industryCopy.projectTagsLabel}:`,
      confidentialResume: tCanvas('confidentialResume'),
      curriculumVitae: tCanvas('curriculumVitae'),
    };
  }, [cv.designConfig, currentTemplate.name, locale, tSections, tBasics, tExperience, tCanvas]);

  const sectionLabels = useMemo(
    () => ({
      basics: tSections('basics'),
      profiles: tSections('profiles'),
      experience: pdfLabels.experience,
      education: pdfLabels.education,
      skills: pdfLabels.skills,
      projects: pdfLabels.projects,
      languages: pdfLabels.languages,
      certifications: pdfLabels.certifications,
      awards: pdfLabels.awards,
      volunteer: pdfLabels.volunteer,
      interests: pdfLabels.interests,
      references: pdfLabels.references,
    }),
    [pdfLabels, tSections]
  );

  useEffect(() => {
    if (xrayMode) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsRenderingPdf(true);
      generateResumePdfWithPageMap(cv, pdfLabels)
        .then(({ blob, pageMap: nextMap }) => {
          if (!cancelled) {
            setPdfBlob(blob);
            setPageMap(nextMap);
          }
        })
        .catch((err) => {
          console.error('[A4CanvasPreview] Frontend PDF render error:', err);
        })
        .finally(() => {
          if (!cancelled) setIsRenderingPdf(false);
        });
    }, 140);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cv, pdfLabels, xrayMode]);

  useEffect(() => {
    if (!selection || !pageMap || xrayMode) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    const rafId = window.requestAnimationFrame(() => {
      const target = viewport.querySelector<HTMLElement>('[data-active-focus="true"]');
      if (!target) return;
      const vpRect = viewport.getBoundingClientRect();
      const elRect = target.getBoundingClientRect();
      if (elRect.bottom < vpRect.top + 60 || elRect.top > vpRect.bottom - 30) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [selection, pageMap, xrayMode]);

  if (xrayMode) {
    return (
      <XrayDomCanvas
        cv={cv}
        zoom={zoom}
        setZoom={setZoom}
        selection={selection}
        onSelect={setSelection ? (next) => setSelection(next) : undefined}
      />
    );
  }

  return (
    <PdfLiveCanvas
      blob={pdfBlob}
      rendering={isRenderingPdf}
      zoom={zoom}
      onZoomChange={setZoom}
      viewportRef={viewportRef}
      pageLabelFormatter={(current, total) => tCanvas('pageIndicator', { current, total })}
      renderPageOverlay={
        setSelection && !hoveredTemplateId
          ? ({ pageIndex }) => (
              <PdfPageOverlay
                pageIndex={pageIndex}
                pageMap={pageMap}
                selection={selection}
                onSelect={(next) => setSelection(next)}
                cv={cv}
                sectionLabels={sectionLabels}
                clickToEditHint={tCanvas('clickToEditHint')}
                showTag={viewMode === undefined || viewMode === 'split'}
                darkPaper={isDarkPaperTemplate(cv.templateId)}
              />
            )
          : undefined
      }
    />
  );
}
