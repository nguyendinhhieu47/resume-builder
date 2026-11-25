/**
 * @file a4-canvas-preview.tsx
 * @description Live Resume Preview orchestrator:
 * - Standard mode: renders the exact `@formepdf` WASM PDF `Blob` onto `<PdfLiveCanvas>` with zero DOM layout overhead.
 * - X-Ray mode (`Alt+X`): mounts `<XrayDomCanvas>` on demand for interactive ATS OCR token bounding boxes.
 */

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { PdfLiveCanvas } from '@/components/pdf-live-canvas';
import { generateResumePdfBlob } from '@/lib/pdf-engine/resume-pdf-document';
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

  const tCanvas = useTranslations('workbench.canvas');
  const tSections = useTranslations('workbench.sections');
  const tExperience = useTranslations('workbench.experience');

  const currentTemplate = getTemplateById(cv.templateId);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [isRenderingPdf, setIsRenderingPdf] = useState<boolean>(false);

  const pdfLabels = useMemo(
    () => ({
      templateName: currentTemplate.name,
      summary: tSections('basics'),
      experience: tSections('experience'),
      education: tSections('education'),
      skills: tSections('skills'),
      projects: tSections('projects'),
      certifications: tSections('certifications'),
      awards: tSections('awards'),
      volunteer: tSections('volunteer'),
      interests: tSections('interests'),
      references: tSections('references'),
      present: tExperience('present'),
      technologies: tCanvas('technologies'),
      confidentialResume: tCanvas('confidentialResume'),
      curriculumVitae: tCanvas('curriculumVitae'),
    }),
    [currentTemplate.name, tSections, tExperience, tCanvas]
  );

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
