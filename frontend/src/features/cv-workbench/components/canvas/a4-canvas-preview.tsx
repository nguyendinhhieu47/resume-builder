/**
 * @file a4-canvas-preview.tsx
 * @description The live CV page: the same PDF as the download, and in the builder the layers to
 * select and edit it. The public CV page uses it too, to look at only.
 */

'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useLocale, useTranslations } from 'next-intl';

import { PdfLiveCanvas } from '@/components/pdf-live-canvas';
import { cvPdfLabels } from '@/lib/cv-pdf-labels';
import type { PageMap } from '@/lib/pdf-engine/page-map';
import { isDarkPaperTemplate } from '@/lib/pdf-engine/pdf-theme';
import { matchesMediaQuery, useIsCompactLayout, useMediaQuery } from '@/lib/use-media-query';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { getEntrySummaries } from '../../lib/editor-selection';
import { moveLimits } from './canvas-sections';
import { useBlockActions } from './use-block-actions';
import { useCvPdf } from './use-cv-pdf';
import { useInlineEditing } from './use-inline-editing';

// Only where the CV can be edited: the public page shows it without them. `loading` keeps the wait
// here; without it React hides the whole page until they have come.
const loading = () => null;
const PdfPageOverlay = dynamic(() => import('./pdf-page-overlay').then((m) => m.PdfPageOverlay), { loading });
const CanvasEditLayer = dynamic(() => import('./canvas-edit-layer').then((m) => m.CanvasEditLayer), { loading });

type CanvasBuilderProp = Pick<UseCvBuilderReturn, 'cv' | 'zoom' | 'setZoom'> &
  Partial<Omit<UseCvBuilderReturn, 'cv' | 'zoom' | 'setZoom'>>;

interface A4CanvasPreviewProps {
  /** The whole builder, or only the CV and the zoom to show the page without editing. */
  builder: CanvasBuilderProp;
  /** Whether making the PDF failed the last time. */
  onFailedChange?: (hasFailed: boolean) => void;
}

export function A4CanvasPreview({ builder, onFailedChange }: A4CanvasPreviewProps) {
  const { cv: baseCv, zoom, setZoom, hoveredTemplateId, selection = null, setSelection, viewMode } = builder;
  const { setRenderedPageCount } = builder;
  const cv = useMemo(
    () => (hoveredTemplateId ? { ...baseCv, templateId: hoveredTemplateId } : baseCv),
    [baseCv, hoveredTemplateId]
  );

  const locale = useLocale();
  const t = useTranslations('workbench.canvas');
  const tSections = useTranslations('workbench.sections');
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [pageMap, setPageMap] = useState<PageMap | null>(null);

  // Tapping tiny text on a phone-sized page is too imprecise: compact screens edit through the forms.
  const isCompactLayout = useIsCompactLayout();
  const isCoarse = useMediaQuery('(pointer: coarse)');
  const isSelectable = Boolean(setSelection) && !hoveredTemplateId && !isCompactLayout;
  const isEditable =
    isSelectable && (viewMode === 'split' || viewMode === 'preview') && Boolean(builder.applyInlinePatch);

  const { designConfig } = cv;
  const pdfLabels = useMemo(() => cvPdfLabels({ designConfig }, locale), [designConfig, locale]);
  const sectionLabels: Record<string, string> = useMemo(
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

  const editing = useInlineEditing({ builder, cv, pageMap, isEnabled: isEditable });
  const { fieldKey, close, selectBlock, openField, addBullet, showDetails } = editing;
  const actions = useBlockActions({ builder, cv, pageMap, sectionLabels, close });

  const handleDrawn = useCallback(
    (map: PageMap) => {
      setPageMap(map);
      if (map.pages.length > 0) setRenderedPageCount?.(map.pages.length);
    },
    [setRenderedPageCount]
  );
  const pdf = useCvPdf({
    cv,
    labels: pdfLabels,
    activeHighlight: editing.activeHighlight,
    showsPlaceholders: Boolean(setSelection),
    onDrawn: handleDrawn,
  });

  const hasFailed = pdf.failures > 0;
  useEffect(() => {
    onFailedChange?.(hasFailed);
  }, [hasFailed, onFailedChange]);

  // Brings the block that was selected in the panel into view, but never moves the page while typing.
  useEffect(() => {
    if (!selection || !pageMap || fieldKey) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const frame = window.requestAnimationFrame(() => {
      const target = viewport.querySelector<HTMLElement>('[data-active-focus="true"]');
      if (!target) return;
      const view = viewport.getBoundingClientRect();
      const block = target.getBoundingClientRect();
      if (block.bottom < view.top + 60 || block.top > view.bottom - 30) {
        target.scrollIntoView({
          behavior: matchesMediaQuery('(prefers-reduced-motion: reduce)') ? 'auto' : 'smooth',
          block: 'center',
        });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selection, pageMap, fieldKey]);

  const limits = useMemo(() => moveLimits(cv, pageMap, selection), [cv, pageMap, selection]);
  const entry =
    selection?.kind === 'item'
      ? getEntrySummaries(cv.content, selection.sectionId).find((item) => item.id === selection.itemId)
      : undefined;
  const sectionLabel = selection
    ? sectionLabels[selection.kind === 'header' ? 'basics' : selection.sectionId]
    : '';
  const selectionLabel = [sectionLabel, entry?.title?.trim()].filter(Boolean).join(' · ');
  const darkPaper = isDarkPaperTemplate(cv.templateId);

  return (
    <PdfLiveCanvas
      blob={pdf.frame?.blob ?? null}
      frameId={pdf.frame?.id}
      onFrameCommitted={pdf.handleFrameDrawn}
      rendering={pdf.isRendering}
      failures={pdf.failures}
      onRetry={pdf.retry}
      zoom={zoom}
      onZoomChange={setZoom}
      viewportRef={viewportRef}
      // In the builder a press on the page is for its text.
      hasLinks={!setSelection}
      labels={{
        zoomOut: t('zoomOut'),
        zoomIn: t('zoomIn'),
        resetZoom: t('resetZoom'),
        rendering: t('renderingStatus'),
        generatingPreview: t('generatingPreview'),
        pageCount: (count) => t('pageCount', { count }),
        pageAlt: (page) => t('pageAlt', { page }),
        failed: t('previewFailed'),
        retry: t('retry'),
      }}
      renderPageOverlay={
        isSelectable
          ? ({ pageIndex, width, height, viewportWidth }) => (
              <PdfPageOverlay
                pageIndex={pageIndex}
                width={width}
                height={height}
                viewportWidth={viewportWidth}
                isCoarse={isCoarse}
                pageMap={pageMap}
                selection={selection}
                onSelect={selectBlock}
                blockHint={t('clickToEditHint')}
                fieldHint={t('clickFieldToEditHint')}
                darkPaper={darkPaper}
                isEditable={isEditable}
                activeFieldKey={fieldKey}
                onActivateField={openField}
                bar={
                  isEditable
                    ? {
                        label: selectionLabel,
                        actions,
                        isHidden: Boolean(entry?.hidden),
                        ...limits,
                        onAddBullet: addBullet,
                        onOpenDetails: showDetails,
                      }
                    : null
                }
              />
            )
          : undefined
      }
      renderCanvasOverlay={
        isEditable && pageMap
          ? ({ pages }) => (
              <CanvasEditLayer
                pages={pages}
                pageMap={pageMap}
                editing={editing}
                // Editable means that the whole builder was passed.
                builder={builder as UseCvBuilderReturn}
                cv={cv}
                sectionLabels={sectionLabels}
                selectionLabel={selectionLabel}
                darkPaper={darkPaper}
              />
            )
          : undefined
      }
    />
  );
}
