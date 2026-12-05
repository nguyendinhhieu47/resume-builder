'use client';

/**
 * @file editor-section-list.tsx
 * @description Level 1 CV section overview list with pinned header sections (Basics, Profiles),
 * inline custom heading overrides, Up/Down reordering, and pointer drag-and-drop.
 */

import React, { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Pencil,
} from 'lucide-react';
import type { CvDetail, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import type { ListSectionId } from '../../lib/editor-selection';
import { usePointerReorder } from '../../hooks/use-pointer-reorder';
import { DragDropIndicator, DragGhostChip } from './drag-visuals';
import styles from './editor.module.css';

export type BodySectionOrderKey = Exclude<ResumeSectionOrderKey, 'summary'>;

export interface SectionMeta {
  /** `undefined` for the single-form header (Basics) section. */
  sectionId?: ListSectionId;
  orderKey?: BodySectionOrderKey;
  label: string;
  icon: React.ReactNode;
  count?: number;
  description: string;
  onAdd?: () => void;
  addLabel?: string;
}

interface EditorSectionListProps {
  cv: CvDetail;
  pinnedSections: SectionMeta[];
  bodySections: SectionMeta[];
  effectiveBodyOrder: BodySectionOrderKey[];
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onOpenSection: (meta: SectionMeta) => void;
  onMoveSection: (
    key: ResumeSectionOrderKey,
    direction: 'up' | 'down',
    visibleKeys: readonly ResumeSectionOrderKey[]
  ) => void;
  onReorderSection: (
    key: ResumeSectionOrderKey,
    toVisibleIndex: number,
    visibleKeys: readonly ResumeSectionOrderKey[]
  ) => void;
  onUpdateTitle: (key: ResumeSectionOrderKey, title: string) => void;
}

export function EditorSectionList({
  cv,
  pinnedSections,
  bodySections,
  effectiveBodyOrder,
  scrollRef,
  onOpenSection,
  onMoveSection,
  onReorderSection,
  onUpdateTitle,
}: EditorSectionListProps) {
  const t = useTranslations('workbench.sections');
  const tCanvas = useTranslations('workbench.canvas');
  const [editingTitleKey, setEditingTitleKey] = useState<ResumeSectionOrderKey | null>(null);
  const bodyListRef = useRef<HTMLDivElement>(null);

  const { activeDrag, getItemProps } = usePointerReorder<BodySectionOrderKey>({
    itemIds: effectiveBodyOrder,
    listRef: bodyListRef,
    scrollRef,
    disabled: editingTitleKey !== null,
    onReorder: (key, _fromIdx, toIdx) => {
      onReorderSection(key, toIdx, effectiveBodyOrder);
    },
  });

  return (
    <>
      {pinnedSections.map((sec) => (
        <div
          key={sec.sectionId ?? 'basics'}
          className={styles.drillRow}
          role="button"
          tabIndex={0}
          onClick={() => onOpenSection(sec)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenSection(sec);
            }
          }}
        >
          <div className={styles.drillRowMain}>
            <span className={styles.sectionIcon}>{sec.icon}</span>
            <div className={styles.drillRowText}>
              <div className={styles.accordionTitleRow}>
                <span className={styles.accordionTitle}>{sec.label}</span>
                {typeof sec.count === 'number' && (
                  <span className={styles.sectionCardBadge}>{sec.count}</span>
                )}
              </div>
              <span className={styles.accordionDesc}>{sec.description}</span>
            </div>
          </div>

          <div className={styles.drillRowActions} onClick={(e) => e.stopPropagation()}>
            <ChevronRight size={14} onClick={() => onOpenSection(sec)} />
          </div>
        </div>
      ))}

      <div ref={bodyListRef} className={styles.draggableListWrap}>
        {bodySections.map((sec, idx) => {
          const orderKey = sec.orderKey!;
          const isEditingHeading = editingTitleKey === orderKey;
          const isDraggingThis = activeDrag?.id === orderKey;
          const itemProps = getItemProps(orderKey, idx, sec.label);

          return (
            <div
              key={orderKey}
              {...itemProps}
              className={`${styles.drillRow} ${styles.draggableRow} ${
                isDraggingThis ? styles.draggingSource : ''
              }`}
              role="button"
              tabIndex={0}
              onClick={() => !isEditingHeading && onOpenSection(sec)}
              onKeyDown={(e) => {
                if (isEditingHeading) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenSection(sec);
                }
              }}
            >
              <div className={styles.drillRowMain}>
                <span className={styles.sectionIcon}>{sec.icon}</span>
                <div className={styles.drillRowText}>
                  {isEditingHeading ? (
                    <div
                      data-no-drag="true"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        className={styles.input}
                        style={{ height: '26px', fontSize: '12px', padding: '2px 8px', width: '200px' }}
                        value={cv.designConfig?.sectionTitles?.[orderKey] ?? sec.label}
                        onChange={(e) => onUpdateTitle(orderKey, e.target.value)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter' || e.key === 'Escape') setEditingTitleKey(null);
                        }}
                        autoFocus
                      />
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => setEditingTitleKey(null)}
                        title={tCanvas('done')}
                      >
                        <Check size={13} />
                      </button>
                    </div>
                  ) : (
                    <div className={styles.accordionTitleRow}>
                      <span className={styles.accordionTitle}>{sec.label}</span>
                      {typeof sec.count === 'number' && (
                        <span className={styles.sectionCardBadge}>{sec.count}</span>
                      )}
                    </div>
                  )}
                  <span className={styles.accordionDesc}>{sec.description}</span>
                </div>
              </div>

              <div
                className={styles.drillRowActions}
                data-no-drag="true"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className={styles.iconBtn}
                  style={{ width: '24px', height: '24px' }}
                  onClick={() => setEditingTitleKey(orderKey)}
                  title={t('renameSection')}
                  aria-label={t('renameSection')}
                >
                  <Pencil size={11} />
                </button>
                <button
                  type="button"
                  className={styles.iconBtn}
                  style={{ width: '24px', height: '24px' }}
                  disabled={idx === 0}
                  onClick={() => onMoveSection(orderKey, 'up', effectiveBodyOrder)}
                  title={t('moveUp')}
                  aria-label={t('moveUp')}
                >
                  <ArrowUp size={12} />
                </button>
                <button
                  type="button"
                  className={styles.iconBtn}
                  style={{ width: '24px', height: '24px' }}
                  disabled={idx === bodySections.length - 1}
                  onClick={() => onMoveSection(orderKey, 'down', effectiveBodyOrder)}
                  title={t('moveDown')}
                  aria-label={t('moveDown')}
                >
                  <ArrowDown size={12} />
                </button>
                <ChevronRight size={14} onClick={() => onOpenSection(sec)} />
              </div>
            </div>
          );
        })}

        {activeDrag ? <DragDropIndicator topPx={activeDrag.indicatorTopPx} /> : null}
      </div>

      {activeDrag ? (
        <DragGhostChip
          label={activeDrag.label}
          x={activeDrag.pointerX}
          y={activeDrag.pointerY}
        />
      ) : null}
    </>
  );
}
