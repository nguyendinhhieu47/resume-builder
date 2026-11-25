/**
 * @file a4-canvas-preview.tsx
 * @description Live Resume Preview orchestrator resolving Industry Preset + custom section titles
 * for 100% pixel-identical `@formepdf` WASM `<PdfLiveCanvas>` and on-demand `<XrayDomCanvas>`.
 */

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { PdfLiveCanvas } from '@/components/pdf-live-canvas';
import { generateResumePdfBlob } from '@/lib/pdf-engine/resume-pdf-document';
import { getIndustryCopy, resolveSectionHeading } from '@/lib/resume-presets';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { getTemplateById } from '../../lib/templates';
import { XrayDomCanvas } from './xray-dom-canvas';

interface A4CanvasPreviewProps {
  builder: Pick<UseCvBuilderReturn, 'cv' | 'zoom' | 'setZoom' | 'xrayMode'> & {
    hoveredTemplateId?: string | null;
  };
}

export function A4CanvasPreview({ builder }: A4CanvasPreviewProps) {
  const { cv: baseCv, zoom, setZoom, xrayMode, hoveredTemplateId } = builder;
  const cv = useMemo(
    () => (hoveredTemplateId ? { ...baseCv, templateId: hoveredTemplateId } : baseCv),
    [baseCv, hoveredTemplateId]
  );

  const locale = useLocale();
  const tCanvas = useTranslations('workbench.canvas');
  const tSections = useTranslations('workbench.sections');
  const tExperience = useTranslations('workbench.experience');

  const currentTemplate = getTemplateById(cv.templateId);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [isRenderingPdf, setIsRenderingPdf] = useState<boolean>(false);

  const pdfLabels = useMemo(() => {
    const design = cv.designConfig;
    const industryCopy = getIndustryCopy(design?.industry, locale);
    return {
      templateName: currentTemplate.name,
      summary: resolveSectionHeading('summary', design, tSections('basics'), locale),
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
  }, [cv.designConfig, currentTemplate.name, locale, tSections, tExperience, tCanvas]);

  useEffect(() => {
    if (xrayMode) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsRenderingPdf(true);
      generateResumePdfBlob(cv, pdfLabels)
        .then((blob) => {
          if (!cancelled) setPdfBlob(blob);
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

  if (xrayMode) {
    return <XrayDomCanvas cv={cv} zoom={zoom} setZoom={setZoom} />;
  }

  return (
    <PdfLiveCanvas
      blob={pdfBlob}
      rendering={isRenderingPdf}
      zoom={zoom}
      onZoomChange={setZoom}
      pageLabelFormatter={(current, total) => tCanvas('pageIndicator', { current, total })}
    />
  );
}
