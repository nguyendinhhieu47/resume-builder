'use client';

/**
 * @file editor-entry-list.tsx
 * @description Level 2 collapsible entry list for any list section (Projects, Experience,
 * Education, Skills, Profiles, etc.) with Up/Down controls and pointer drag-and-drop.
 */

import React, { useMemo, useRef } from 'react';
import { useTranslations } from 'next-intl';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Trash2,
} from 'lucide-react';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import {
  isSameSelection,
  type EditorSelection,
  type EntrySummary,
  type ListSectionId,
} from '../../lib/editor-selection';
import { usePointerReorder } from '../../hooks/use-pointer-reorder';
import { DragDropIndicator, DragGhostChip } from './drag-visuals';
import styles from './editor.module.css';

interface EditorEntryListProps {
  builder: UseCvBuilderReturn;
  sectionId: ListSectionId;
  entries: EntrySummary[];
  resolvedSelection: Extract<EditorSelection, { kind: 'section' | 'item' }>;
  expandedKeys: Set<string>;
  setExpandedKeys: React.Dispatch<React.SetStateAction<Set<string>>>;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onToggleVisibility: (id: string) => void;
  onRemove: (id: string) => void;
  renderForm: (entryId: string) => React.ReactNode;
}

export function EditorEntryList({
  builder,
  sectionId,
  entries,
  resolvedSelection,
  expandedKeys,
  setExpandedKeys,
  scrollRef,
  onToggleVisibility,
  onRemove,
  renderForm,
}: EditorEntryListProps) {
  const { selection, setSelection, moveSectionItem, reorderSectionItem } = builder;
  const t = useTranslations('workbench.sections');
  const tExp = useTranslations('workbench.experience');
  const listRef = useRef<HTMLDivElement>(null);

  const entryIds = useMemo(() => entries.map((e) => e.id), [entries]);

  const { activeDrag, getItemProps } = usePointerReorder<string>({
    itemIds: entryIds,
    listRef,
    scrollRef,
    onReorder: (fromId, _fromIdx, toIdx) => {
      reorderSectionItem(sectionId, fromId, toIdx);
    },
  });

  if (entries.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-tertiary)' }}>
        <p>{t('drillEmpty')}</p>
      </div>
    );
  }

  return (
    <>
      <div ref={listRef} className={styles.draggableListWrap}>
        {entries.map((entry, idx) => {
          const entryKey = `${sectionId}:${entry.id}`;
          const isSelectedEntry =
            resolvedSelection.kind === 'item' && resolvedSelection.itemId === entry.id;
          const isOpen = expandedKeys.has(entryKey) || isSelectedEntry;
          const isDraggingThis = activeDrag?.id === entry.id;
          const displayTitle = entry.title || t('drillUntitled');

          const itemProps = getItemProps(entry.id, idx, displayTitle);

          const toggleEntry = () => {
            setExpandedKeys((prev) => {
              const next = new Set(prev);
              if (resolvedSelection.kind === 'item') {
                next.add(`${sectionId}:${resolvedSelection.itemId}`);
              }
              if (isOpen) next.delete(entryKey);
              else next.add(entryKey);
              return next;
            });
            setSelection(
              isOpen
                ? { kind: 'section', sectionId }
                : { kind: 'item', sectionId, itemId: entry.id }
            );
          };

          return (
            <div
              key={entry.id}
              data-entry-id={entry.id}
              data-drag-item-id={itemProps['data-drag-item-id']}
              data-drag-group={itemProps['data-drag-group']}
              className={`${styles.entryAccordionCard} ${
                isOpen ? styles.entryAccordionCardOpen : ''
              } ${isSelectedEntry ? styles.entryAccordionCardActive : ''} ${
                entry.hidden ? styles.entryAccordionCardHidden : ''
              } ${isDraggingThis ? styles.draggingSource : ''}`}
            >
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isOpen}
                className={`${styles.entryAccordionHeader} ${styles.draggableRow}`}
                onPointerDown={itemProps.onPointerDown}
                onClick={toggleEntry}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleEntry();
                  }
                }}
              >
                <div className={styles.drillRowMain}>
                  <span className={styles.sectionCardBadge}>{idx + 1}</span>
                  <div className={styles.drillRowText}>
                    <div className={styles.drillRowTitle}>{displayTitle}</div>
                    {entry.subtitle ? (
                      <div className={styles.drillRowSub}>{entry.subtitle}</div>
                    ) : null}
                  </div>
                </div>
                <div className={styles.drillRowActions} data-no-drag="true">
                  {entry.hidden ? (
                    <span className="badge badge--neutral" style={{ fontSize: '10px' }}>
                      {t('drillHidden')}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className={styles.iconBtn}
                    style={{ width: '24px', height: '24px' }}
                    disabled={idx === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      moveSectionItem(sectionId, entry.id, 'up');
                    }}
                    title={t('moveItemUp')}
                    aria-label={t('moveItemUp')}
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    style={{ width: '24px', height: '24px' }}
                    disabled={idx === entries.length - 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      moveSectionItem(sectionId, entry.id, 'down');
                    }}
                    title={t('moveItemDown')}
                    aria-label={t('moveItemDown')}
                  >
                    <ArrowDown size={12} />
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    style={{ width: '24px', height: '24px' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleVisibility(entry.id);
                    }}
                    title={entry.hidden ? tExp('includePdf') : tExp('hidePdf')}
                    aria-label={entry.hidden ? tExp('includePdf') : tExp('hidePdf')}
                  >
                    {entry.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                  <button
                    type="button"
                    className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                    style={{ width: '24px', height: '24px' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedKeys((prev) => {
                        const next = new Set(prev);
                        next.delete(entryKey);
                        return next;
                      });
                      onRemove(entry.id);
                    }}
                    title={tExp('deleteEntry')}
                    aria-label={tExp('deleteEntry')}
                  >
                    <Trash2 size={13} />
                  </button>
                  {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </div>
              </div>
              {isOpen ? (
                <div
                  className={`${styles.entryAccordionBody} ${styles.entryMode}`}
                  onFocusCapture={() => {
                    const next: EditorSelection = {
                      kind: 'item',
                      sectionId,
                      itemId: entry.id,
                    };
                    if (!isSameSelection(selection, next)) {
                      setSelection(next);
                    }
                  }}
                >
                  {renderForm(entry.id)}
                </div>
              ) : null}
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
