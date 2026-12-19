/**
 * @file a4-canvas-preview.tsx
 * @description Live Resume Preview orchestrator resolving Industry Preset + custom section titles
 * for 100% pixel-identical `@formepdf` WASM `<PdfLiveCanvas>`, interactive `<PdfPageOverlay>`,
 * and on-demand `<XrayDomCanvas>`.
 */

'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useLocale, useTranslations } from 'next-intl';
import { PdfLiveCanvas, type PdfCanvasPageMetric } from '@/components/pdf-live-canvas';
import type { CvDetail, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import {
  parseResumeFieldKey,
  pdfFieldKeys,
  type PageMapFieldNode,
  type PageMapNode,
  type PdfFieldPopoverKind,
} from '@/lib/pdf-engine/page-map';
import {
  generateResumePdfWithPageMap,
  TWO_COL_SIDEBAR_KEYS,
  type ActivePdfHighlight,
  type PageMap,
} from '@/lib/pdf-engine/resume-pdf-document';
import { isDarkPaperTemplate } from '@/lib/pdf-engine/pdf-theme';
import { getDocumentPdfLabels } from '@/lib/pdf-engine/pdf-labels';
import { getTemplateSpec } from '@/lib/pdf-engine/template-specs';
import { resolveDocumentLanguage } from '@/i18n/locales';
import {
  getIndustryCopy,
  resolveEffectiveSectionOrder,
  resolveSectionHeading,
} from '@/lib/resume-presets';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import {
  skillEntryId,
  type EditorSelection,
  type ListSectionId,
} from '../../lib/editor-selection';
import {
  applyInlineFieldValue,
  fieldTargetToSelection,
  isHighlightSection,
  readInlineFieldValue,
  type HighlightSectionId,
} from '../../lib/inline-field-binding';
import { useIsCompactLayout } from '@/lib/use-media-query';
import { getTemplateById } from '../../lib/templates';
import { PdfInlineFieldEditor, type CanvasPageRect } from './pdf-inline-field-editor';
import { PdfPageOverlay } from './pdf-page-overlay';

const PdfCompositePopover = dynamic(
  () => import('./pdf-composite-popover').then((m) => m.PdfCompositePopover),
  { ssr: false }
);
const XrayDomCanvas = dynamic(
  () => import('./xray-dom-canvas').then((m) => m.XrayDomCanvas),
  { ssr: false }
);

type CanvasBuilderProp = Pick<UseCvBuilderReturn, 'cv' | 'zoom' | 'setZoom' | 'xrayMode'> &
  Partial<Omit<UseCvBuilderReturn, 'cv' | 'zoom' | 'setZoom' | 'xrayMode'>>;

interface A4CanvasPreviewProps {
  builder: CanvasBuilderProp;
}

const PAGE_STACK_GAP_PX = 24;

function getSameColumnVisibleSectionKeys(
  cv: CvDetail,
  pageMap: PageMap | null,
  sectionKey: ResumeSectionOrderKey
): ResumeSectionOrderKey[] {
  if (!pageMap) return [];
  const spec = getTemplateSpec(cv.templateId || 'harvard-ats-clean');
  const isTwoCol = spec.columns === 2;
  const targetSidebar = isTwoCol && TWO_COL_SIDEBAR_KEYS.has(sectionKey);
  const ordered = resolveEffectiveSectionOrder(cv.designConfig);
  return ordered.filter((k) => {
    if (isTwoCol && TWO_COL_SIDEBAR_KEYS.has(k) !== targetSidebar) return false;
    if (k === 'summary') {
      return (
        pageMap.nodes.some((n) => n.key === 'header-summary') ||
        (pageMap.fields ?? []).some((f) => f.kind === 'sectionTitle' && f.sectionKey === 'summary')
      );
    }
    return pageMap.nodes.some((n) => n.kind === 'section' && n.sectionId === k);
  });
}

function getVisibleSectionItemIds(
  cv: CvDetail,
  pageMap: PageMap | null,
  sectionId: ListSectionId
): string[] {
  if (!pageMap) return [];
  const renderedIds = new Set(
    pageMap.nodes
      .filter(
        (n): n is Extract<PageMapNode, { kind: 'item' }> =>
          n.kind === 'item' && n.sectionId === sectionId
      )
      .map((n) => n.itemId)
  );
  const rawList = (cv.content[sectionId] as Array<{ id?: string }> | undefined) ?? [];
  const orderedIds: string[] = [];
  rawList.forEach((item, idx) => {
    const id = sectionId === 'skills' ? skillEntryId(item, idx) : item.id || String(idx);
    if (renderedIds.has(id)) {
      orderedIds.push(id);
    }
  });
  return orderedIds;
}

function computePageRects(pages: ReadonlyArray<PdfCanvasPageMetric>): {
  pageRects: CanvasPageRect[];
  stackWidth: number;
  stackHeight: number;
} {
  const stackWidth = pages.reduce((max, p) => Math.max(max, p.width), 0);
  const pageRects: CanvasPageRect[] = [];
  let accTop = 0;
  for (const pg of pages) {
    pageRects.push({
      left: (stackWidth - pg.width) / 2,
      top: accTop,
      width: pg.width,
      height: pg.height,
    });
    accTop += pg.height + PAGE_STACK_GAP_PX;
  }
  return {
    pageRects,
    stackWidth,
    stackHeight: Math.max(0, accTop - PAGE_STACK_GAP_PX),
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

  const currentTemplate = getTemplateById(cv.templateId);
  const [pendingFrame, setPendingFrame] = useState<{ id: number; blob: Blob } | null>(null);
  const [displayedPageMap, setDisplayedPageMap] = useState<PageMap | null>(null);
  const [isRenderingPdf, setIsRenderingPdf] = useState<boolean>(false);
  const [activeFieldKey, setActiveFieldKey] = useState<string | null>(null);
  const [insertedEmptyBulletKey, setInsertedEmptyBulletKey] = useState<string | null>(null);
  const [activeDetails, setActiveDetails] = useState<{
    sectionId: ListSectionId;
    itemId: string;
    anchorNode: PageMapNode;
  } | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const framesRef = useRef<Map<number, PageMap>>(new Map());
  const nextFrameIdRef = useRef(0);
  const lastRemovedBulletRef = useRef<{
    sectionId: string;
    itemId: string;
    index: number;
    at: number;
  } | null>(null);

  // Tapping tiny text on a phone-sized page is too imprecise: compact screens edit through the forms.
  const isCompactLayout = useIsCompactLayout();
  const inlineEditEnabled =
    !isCompactLayout &&
    (viewMode === 'split' || viewMode === 'preview') &&
    !hoveredTemplateId &&
    !xrayMode &&
    Boolean(builder.applyInlinePatch);

  const effectiveActiveFieldKey = inlineEditEnabled ? activeFieldKey : null;
  const effectiveActiveDetails = inlineEditEnabled ? activeDetails : null;

  const activeFieldTarget = useMemo(
    () => (effectiveActiveFieldKey ? parseResumeFieldKey(effectiveActiveFieldKey) : undefined),
    [effectiveActiveFieldKey]
  );

  const activeHighlight = useMemo<ActivePdfHighlight | null>(() => {
    if (activeFieldTarget?.kind !== 'itemHighlight') return null;
    return {
      sectionId: activeFieldTarget.sectionId,
      itemId: activeFieldTarget.itemId,
      index: activeFieldTarget.index,
    };
  }, [activeFieldTarget]);

  const docLang = resolveDocumentLanguage(cv.designConfig?.documentLanguage, locale);

  const pdfLabels = useMemo(() => {
    const design = cv.designConfig;
    const baseLabels = getDocumentPdfLabels(docLang);
    const industryCopy = getIndustryCopy(design?.industry, docLang);
    return {
      docLang,
      templateName: currentTemplate.name,
      summary: resolveSectionHeading('summary', design, baseLabels.summary, docLang),
      objective: baseLabels.objective,
      experience: resolveSectionHeading('experience', design, baseLabels.experience, docLang),
      education: resolveSectionHeading('education', design, baseLabels.education, docLang),
      skills: resolveSectionHeading('skills', design, baseLabels.skills, docLang),
      projects: resolveSectionHeading('projects', design, baseLabels.projects, docLang),
      languages: resolveSectionHeading('languages', design, baseLabels.languages, docLang),
      certifications: resolveSectionHeading(
        'certifications',
        design,
        baseLabels.certifications,
        docLang
      ),
      awards: resolveSectionHeading('awards', design, baseLabels.awards, docLang),
      volunteer: resolveSectionHeading('volunteer', design, baseLabels.volunteer, docLang),
      interests: resolveSectionHeading('interests', design, baseLabels.interests, docLang),
      references: resolveSectionHeading('references', design, baseLabels.references, docLang),
      present: baseLabels.present,
      technologies:
        docLang === 'zh-CN' || docLang === 'zh-TW' || docLang === 'ja'
          ? `${industryCopy.projectTagsLabel}：`
          : `${industryCopy.projectTagsLabel}:`,
      confidentialResume: baseLabels.confidentialResume,
      curriculumVitae: baseLabels.curriculumVitae,
      pagePattern: baseLabels.pagePattern,
      candidateFallback: baseLabels.candidateFallback,
      fluency: baseLabels.fluency,
    };
  }, [cv.designConfig, currentTemplate.name, docLang]);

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

  const cleanupEmptyInsertedBullet = useCallback(
    (closingKey: string | null) => {
      if (!closingKey || closingKey !== insertedEmptyBulletKey) return;
      const target = parseResumeFieldKey(closingKey);
      if (target?.kind === 'itemHighlight' && isHighlightSection(target.sectionId)) {
        const val = readInlineFieldValue(cv, target, sectionLabels);
        if (val.trim().length === 0) {
          builder.removeEntryHighlight?.(target.sectionId, target.itemId, target.index);
          lastRemovedBulletRef.current = {
            sectionId: target.sectionId,
            itemId: target.itemId,
            index: target.index,
            at: Date.now(),
          };
        }
      }
      setInsertedEmptyBulletKey(null);
    },
    [insertedEmptyBulletKey, cv, sectionLabels, builder]
  );

  const handleFrameCommitted = useCallback(
    (committedId: number) => {
      const committedMap = framesRef.current.get(committedId);
      if (committedMap) {
        setDisplayedPageMap(committedMap);
        if (committedMap.pages.length > 0) {
          builder.setRenderedPageCount?.(committedMap.pages.length);
        }
      }
    },
    [builder]
  );

  useEffect(() => {
    if (xrayMode) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsRenderingPdf(true);
      generateResumePdfWithPageMap(cv, pdfLabels, { activeHighlight })
        .then(({ blob, pageMap: nextMap }) => {
          if (!cancelled) {
            const id = ++nextFrameIdRef.current;
            framesRef.current.set(id, nextMap);
            if (framesRef.current.size > 6) {
              const oldestKey = framesRef.current.keys().next().value;
              if (oldestKey !== undefined) {
                framesRef.current.delete(oldestKey);
              }
            }
            setPendingFrame({ id, blob });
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
  }, [cv, pdfLabels, activeHighlight, xrayMode]);

  useEffect(() => {
    if (!selection || !displayedPageMap || xrayMode || effectiveActiveFieldKey) return;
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
  }, [selection, displayedPageMap, xrayMode, effectiveActiveFieldKey]);

  const handleBlockSelect = useCallback(
    (next: EditorSelection) => {
      cleanupEmptyInsertedBullet(effectiveActiveFieldKey);
      setActiveFieldKey(null);
      setActiveDetails(null);
      setSelection?.(next);
    },
    [cleanupEmptyInsertedBullet, effectiveActiveFieldKey, setSelection]
  );

  const handleActivateField = useCallback(
    (field: PageMapFieldNode) => {
      cleanupEmptyInsertedBullet(effectiveActiveFieldKey);
      setActiveDetails(null);
      let nextKey = field.key;
      const removed = lastRemovedBulletRef.current;
      if (
        removed &&
        Date.now() - removed.at < 200 &&
        field.kind === 'itemHighlight' &&
        field.sectionId === removed.sectionId &&
        field.itemId === removed.itemId &&
        field.index > removed.index
      ) {
        nextKey = pdfFieldKeys.itemHighlight(field.sectionId, field.itemId, field.index - 1);
      }
      lastRemovedBulletRef.current = null;
      setActiveFieldKey(nextKey);
      const nextSelection = fieldTargetToSelection(field);
      if (nextSelection) {
        setSelection?.(nextSelection);
      }
    },
    [cleanupEmptyInsertedBullet, effectiveActiveFieldKey, setSelection]
  );

  const handleCloseInlineField = useCallback(() => {
    cleanupEmptyInsertedBullet(effectiveActiveFieldKey);
    setActiveFieldKey(null);
  }, [cleanupEmptyInsertedBullet, effectiveActiveFieldKey]);

  const handleActionAddBullet = useCallback(
    (sectionId: HighlightSectionId, itemId: string) => {
      if (!builder.insertEntryHighlight) return;
      cleanupEmptyInsertedBullet(effectiveActiveFieldKey);
      const newIndex = builder.insertEntryHighlight(sectionId, itemId);
      const nextKey = pdfFieldKeys.itemHighlight(sectionId, itemId, newIndex);
      setInsertedEmptyBulletKey(nextKey);
      setActiveDetails(null);
      setActiveFieldKey(nextKey);
    },
    [builder, cleanupEmptyInsertedBullet, effectiveActiveFieldKey]
  );

  const handleActionOpenDetails = useCallback(
    (sectionId: ListSectionId, itemId: string, anchorNode: PageMapNode) => {
      cleanupEmptyInsertedBullet(effectiveActiveFieldKey);
      setActiveFieldKey(null);
      setActiveDetails({ sectionId, itemId, anchorNode });
    },
    [cleanupEmptyInsertedBullet, effectiveActiveFieldKey]
  );

  const handleActionToggleHide = useCallback(
    (sectionId: ListSectionId, itemId: string) => {
      const toggleMap: Record<ListSectionId, ((id: string) => void) | undefined> = {
        profiles: builder.toggleProfileVisibility,
        experience: builder.toggleExperienceVisibility,
        education: builder.toggleEducationVisibility,
        skills: builder.toggleSkillVisibility,
        projects: builder.toggleProjectVisibility,
        languages: builder.toggleLanguageVisibility,
        awards: builder.toggleAwardVisibility,
        certifications: builder.toggleCertificationVisibility,
        interests: builder.toggleInterestVisibility,
        volunteer: builder.toggleVolunteerVisibility,
        references: builder.toggleReferenceVisibility,
      };
      toggleMap[sectionId]?.(itemId);
    },
    [builder]
  );

  const handleActionDeleteItem = useCallback(
    (sectionId: ListSectionId, itemId: string) => {
      const removeMap: Record<ListSectionId, ((id: string) => void) | undefined> = {
        profiles: builder.removeProfile,
        experience: builder.removeExperience,
        education: builder.removeEducation,
        skills: builder.removeSkill,
        projects: builder.removeProject,
        languages: builder.removeLanguage,
        awards: builder.removeAward,
        certifications: builder.removeCertification,
        interests: builder.removeInterest,
        volunteer: builder.removeVolunteer,
        references: builder.removeReference,
      };
      setActiveFieldKey(null);
      setActiveDetails(null);
      removeMap[sectionId]?.(itemId);
      setSelection?.({ kind: 'section', sectionId });
    },
    [builder, setSelection]
  );

  const handleActionAddSectionItem = useCallback(
    (sectionId: ListSectionId) => {
      const addMap: Record<ListSectionId, (() => void) | undefined> = {
        profiles: () => builder.addProfile?.(),
        experience: builder.addExperience,
        education: builder.addEducation,
        skills: builder.addSkill,
        projects: builder.addProject,
        languages: builder.addLanguage,
        awards: builder.addAward,
        certifications: builder.addCertification,
        interests: builder.addInterest,
        volunteer: builder.addVolunteer,
        references: builder.addReference,
      };
      addMap[sectionId]?.();
    },
    [builder]
  );

  const handleActionMoveSection = useCallback(
    (sectionKey: ResumeSectionOrderKey, direction: 'up' | 'down') => {
      const columnKeys = getSameColumnVisibleSectionKeys(cv, displayedPageMap, sectionKey);
      builder.moveSectionOrder?.(
        sectionKey,
        direction,
        columnKeys.length > 0 ? columnKeys : undefined
      );
    },
    [builder, cv, displayedPageMap]
  );

  const handleActionMoveItem = useCallback(
    (sectionId: ListSectionId, itemId: string, direction: 'up' | 'down') => {
      builder.moveSectionItem?.(sectionId, itemId, direction, { visibleOnly: true });
    },
    [builder]
  );

  const { canMoveFocusedUp, canMoveFocusedDown } = useMemo(() => {
    if (!selection || !displayedPageMap) {
      return { canMoveFocusedUp: true, canMoveFocusedDown: true };
    }
    if (selection.kind === 'item') {
      const visibleIds = getVisibleSectionItemIds(cv, displayedPageMap, selection.sectionId);
      const idx = visibleIds.indexOf(selection.itemId);
      if (idx < 0) return { canMoveFocusedUp: false, canMoveFocusedDown: false };
      return {
        canMoveFocusedUp: idx > 0,
        canMoveFocusedDown: idx < visibleIds.length - 1,
      };
    }
    if (selection.kind === 'section') {
      const key = selection.sectionId as ResumeSectionOrderKey;
      const columnKeys = getSameColumnVisibleSectionKeys(cv, displayedPageMap, key);
      const idx = columnKeys.indexOf(key);
      if (idx < 0) return { canMoveFocusedUp: false, canMoveFocusedDown: false };
      return {
        canMoveFocusedUp: idx > 0,
        canMoveFocusedDown: idx < columnKeys.length - 1,
      };
    }
    return { canMoveFocusedUp: true, canMoveFocusedDown: true };
  }, [selection, cv, displayedPageMap]);

  const handleActionAskAi = useCallback(
    (node: PageMapNode) => {
      if (!builder.askAiWithContext) return;
      if (node.kind === 'header') {
        builder.askAiWithContext({
          section: 'personalInfo',
          label: sectionLabels.basics || 'Summary',
          text: cv.content.personalInfo.summary || cv.content.personalInfo.title || '',
        });
        return;
      }
      const sectionKey = node.sectionId;
      const sectionTitle = (sectionLabels as Record<string, string>)[sectionKey] || sectionKey;
      const list = (cv.content[sectionKey as keyof typeof cv.content] as unknown) ?? [];
      if (node.kind === 'item' && Array.isArray(list)) {
        const idx = list.findIndex(
          (entry, i) =>
            (sectionKey === 'skills'
              ? skillEntryId(entry as { id?: string; name?: string }, i)
              : (entry as { id?: string }).id || String(i)) === node.itemId
        );
        const targetItem = idx >= 0 ? list[idx] : undefined;
        builder.askAiWithContext({
          section: sectionKey,
          itemId: node.itemId,
          label: sectionTitle,
          text: targetItem ? JSON.stringify(targetItem) : '',
        });
        return;
      }
      builder.askAiWithContext({
        section: sectionKey,
        label: sectionTitle,
        text: Array.isArray(list) ? JSON.stringify(list.slice(0, 5)) : '',
      });
    },
    [builder, cv, sectionLabels]
  );

  const actionLabels = useMemo(
    () => ({
      addBullet: tCanvas('addBullet'),
      addDetails: tCanvas('addDetails'),
      addEntry: tCanvas('addEntry'),
      hideEntry: tCanvas('hideEntry'),
      showEntry: tCanvas('showEntry'),
      deleteEntry: tCanvas('deleteEntry'),
      moveSectionUp: tCanvas('moveSectionUp'),
      moveSectionDown: tCanvas('moveSectionDown'),
      moveItemUp: tCanvas('moveItemUp'),
      moveItemDown: tCanvas('moveItemDown'),
      askAi: tCanvas('askAi'),
    }),
    [tCanvas]
  );

  const popoverTitles: Record<PdfFieldPopoverKind | 'item-details', string> = useMemo(
    () => ({
      contacts: tCanvas('contactsPopoverTitle'),
      dates: tCanvas('datesPopoverTitle'),
      'skill-visual': tCanvas('skillPopoverTitle'),
      'edu-degree': tCanvas('educationPopoverTitle'),
      language: tCanvas('languagePopoverTitle'),
      'ref-role': tCanvas('refRolePopoverTitle'),
      'ref-contact': tCanvas('refContactPopoverTitle'),
      'item-details': tCanvas('detailsPopoverTitle'),
    }),
    [tCanvas]
  );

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

  const darkPaper = isDarkPaperTemplate(cv.templateId);
  const fullBuilder = inlineEditEnabled ? (builder as UseCvBuilderReturn) : null;

  return (
    <PdfLiveCanvas
      blob={pendingFrame?.blob ?? null}
      frameId={pendingFrame?.id}
      onFrameCommitted={handleFrameCommitted}
      rendering={isRenderingPdf}
      zoom={zoom}
      onZoomChange={setZoom}
      viewportRef={viewportRef}
      pageLabelFormatter={(current, total) => tCanvas('pageIndicator', { current, total })}
      labels={{
        zoomOut: tCanvas('zoomOut'),
        zoomIn: tCanvas('zoomIn'),
        resetZoom: tCanvas('resetZoom'),
        rendering: tCanvas('renderingStatus'),
        generatingPreview: tCanvas('generatingPreview'),
      }}
      renderPageOverlay={
        setSelection && !hoveredTemplateId && !isCompactLayout
          ? ({ pageIndex }) => (
              <PdfPageOverlay
                pageIndex={pageIndex}
                pageMap={displayedPageMap}
                selection={selection}
                onSelect={handleBlockSelect}
                cv={cv}
                sectionLabels={sectionLabels}
                clickToEditHint={tCanvas('clickToEditHint')}
                fieldClickHint={tCanvas('clickFieldToEditHint')}
                showTag={inlineEditEnabled || viewMode === undefined || viewMode === 'split'}
                darkPaper={darkPaper}
                inlineEditEnabled={inlineEditEnabled}
                activeFieldKey={effectiveActiveFieldKey}
                onActivateField={handleActivateField}
                actionLabels={actionLabels}
                onActionAddBullet={handleActionAddBullet}
                onActionOpenDetails={handleActionOpenDetails}
                onActionToggleHide={handleActionToggleHide}
                onActionDeleteItem={handleActionDeleteItem}
                onActionAddSectionItem={handleActionAddSectionItem}
                onActionMoveSection={handleActionMoveSection}
                onActionMoveItem={handleActionMoveItem}
                onActionAskAi={builder.askAiWithContext ? handleActionAskAi : undefined}
                canMoveFocusedUp={canMoveFocusedUp}
                canMoveFocusedDown={canMoveFocusedDown}
              />
            )
          : undefined
      }
      renderCanvasOverlay={
        inlineEditEnabled && fullBuilder && displayedPageMap
          ? ({ pages }) => {
              const { pageRects, stackWidth, stackHeight } = computePageRects(pages);

              const activeFieldNode = effectiveActiveFieldKey
                ? (displayedPageMap.fields ?? []).find((f) => f.key === effectiveActiveFieldKey)
                : undefined;

              if (activeFieldNode) {
                const pageRect = pageRects[activeFieldNode.page];
                const pageSizePt = displayedPageMap.pages[activeFieldNode.page];
                if (!pageRect || !pageSizePt || pageSizePt.width <= 0 || pageSizePt.height <= 0) {
                  return null;
                }

                if (activeFieldNode.style.editorKind === 'inline') {
                  const value = readInlineFieldValue(cv, activeFieldNode, sectionLabels);
                  const preserveDelimiterDraft =
                    activeFieldNode.kind === 'itemField' &&
                    (activeFieldNode.field === 'inline' ||
                      activeFieldNode.field === 'technologies');

                  const isBullet =
                    activeFieldNode.kind === 'itemHighlight' &&
                    isHighlightSection(activeFieldNode.sectionId);

                  return (
                    <PdfInlineFieldEditor
                      key={activeFieldNode.key}
                      field={activeFieldNode}
                      pageRect={pageRect}
                      pageSizePt={pageSizePt}
                      value={value}
                      preserveDelimiterDraft={preserveDelimiterDraft}
                      darkPaper={darkPaper}
                      onChange={(nextValue) => {
                        fullBuilder.applyInlinePatch(activeFieldNode.key, (prev) =>
                          applyInlineFieldValue(prev, activeFieldNode, nextValue)
                        );
                      }}
                      onCommitAndClose={handleCloseInlineField}
                      onCancel={handleCloseInlineField}
                      onBulletEnter={
                        isBullet
                          ? () => {
                              const nextIndex = fullBuilder.insertEntryHighlight(
                                activeFieldNode.sectionId as HighlightSectionId,
                                activeFieldNode.itemId,
                                activeFieldNode.index
                              );
                              const nextKey = pdfFieldKeys.itemHighlight(
                                activeFieldNode.sectionId,
                                activeFieldNode.itemId,
                                nextIndex
                              );
                              setInsertedEmptyBulletKey(nextKey);
                              setActiveFieldKey(nextKey);
                            }
                          : undefined
                      }
                      onBulletBackspaceEmpty={
                        isBullet
                          ? () => {
                              const { sectionId, itemId, index } = activeFieldNode;
                              setInsertedEmptyBulletKey(null);
                              fullBuilder.removeEntryHighlight(
                                sectionId as HighlightSectionId,
                                itemId,
                                index
                              );
                              if (index > 0) {
                                setActiveFieldKey(
                                  pdfFieldKeys.itemHighlight(sectionId, itemId, index - 1)
                                );
                              } else {
                                setActiveFieldKey(null);
                              }
                            }
                          : undefined
                      }
                    />
                  );
                }

                if (
                  activeFieldNode.style.editorKind === 'popover' &&
                  activeFieldNode.style.popoverKind
                ) {
                  const scaleX = pageRect.width / pageSizePt.width;
                  const scaleY = pageRect.height / pageSizePt.height;
                  const anchorRect = {
                    left: pageRect.left + activeFieldNode.x * scaleX,
                    top: pageRect.top + activeFieldNode.y * scaleY,
                    width: activeFieldNode.width * scaleX,
                    height: activeFieldNode.height * scaleY,
                  };
                  return (
                    <PdfCompositePopover
                      key={activeFieldNode.key}
                      spec={{
                        mode: 'field',
                        popoverKind: activeFieldNode.style.popoverKind,
                        sectionId:
                          activeFieldNode.kind === 'itemField'
                            ? activeFieldNode.sectionId
                            : undefined,
                        itemId:
                          activeFieldNode.kind === 'itemField' ? activeFieldNode.itemId : undefined,
                      }}
                      anchorRect={anchorRect}
                      stackWidth={stackWidth}
                      stackHeight={stackHeight}
                      builder={fullBuilder}
                      title={popoverTitles[activeFieldNode.style.popoverKind]}
                      doneLabel={tCanvas('done')}
                      onClose={() => setActiveFieldKey(null)}
                    />
                  );
                }
              }

              if (effectiveActiveDetails) {
                const liveNode =
                  displayedPageMap.nodes.find(
                    (n) =>
                      n.kind === 'item' &&
                      n.sectionId === effectiveActiveDetails.sectionId &&
                      n.itemId === effectiveActiveDetails.itemId
                  ) ?? effectiveActiveDetails.anchorNode;
                const pageRect = pageRects[liveNode.page];
                const pageSizePt = displayedPageMap.pages[liveNode.page];
                if (!pageRect || !pageSizePt || pageSizePt.width <= 0 || pageSizePt.height <= 0) {
                  return null;
                }
                const scaleX = pageRect.width / pageSizePt.width;
                const scaleY = pageRect.height / pageSizePt.height;
                const anchorRect = {
                  left: pageRect.left + liveNode.x * scaleX,
                  top: pageRect.top + liveNode.y * scaleY,
                  width: liveNode.width * scaleX,
                  height: liveNode.height * scaleY,
                };
                return (
                  <PdfCompositePopover
                    key={`details:${effectiveActiveDetails.sectionId}:${effectiveActiveDetails.itemId}`}
                    spec={{
                      mode: 'item-details',
                      sectionId: effectiveActiveDetails.sectionId,
                      itemId: effectiveActiveDetails.itemId,
                    }}
                    anchorRect={anchorRect}
                    stackWidth={stackWidth}
                    stackHeight={stackHeight}
                    builder={fullBuilder}
                    title={popoverTitles['item-details']}
                    doneLabel={tCanvas('done')}
                    onClose={() => setActiveDetails(null)}
                  />
                );
              }

              return null;
            }
          : undefined
      }
    />
  );
}
