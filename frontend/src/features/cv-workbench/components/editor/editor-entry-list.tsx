'use client';

import { useRef, type ReactNode } from 'react';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { usePointerReorder } from '../../hooks/use-pointer-reorder';
import type { EntryRow } from '../../lib/entry-rows';
import { DragDropIndicator, DragGhostChip, dragRowData } from './drag-visuals';
import { EntryCard } from './entry-card';
import { entryActions, type BodySectionId } from './section-meta';
import type { useOpenEntries } from './use-open-entries';
import styles from './editor-entry-list.module.css';

interface EditorEntryListProps {
  builder: UseCvBuilderReturn;
  sectionId: BodySectionId;
  entries: EntryRow[];
  openEntries: ReturnType<typeof useOpenEntries>;
  untitledLabel: string;
  onRemove: (entry: EntryRow) => void;
  renderForm: (entryId: string) => ReactNode;
}

/** The entries of a section as cards; an open one holds its form. */
export function EditorEntryList({
  builder,
  sectionId,
  entries,
  openEntries,
  untitledLabel,
  onRemove,
  renderForm,
}: EditorEntryListProps) {
  const { moveSectionItem, reorderSectionItem } = builder;
  const { toggleHidden } = entryActions(builder, sectionId);
  const listRef = useRef<HTMLDivElement>(null);

  const { activeDrag, getItemProps, getHandleProps } = usePointerReorder<string>({
    itemIds: entries.map((entry) => entry.id),
    listRef,
    onReorder: (id, _from, to) => reorderSectionItem(sectionId, id, to),
  });

  return (
    <div ref={listRef} className={styles.listBox}>
      <ul className={styles.list}>
        {entries.map((entry, index) => {
          const { id } = entry;
          const dragLabel = entry.title || untitledLabel;
          return (
            <EntryCard
              key={id}
              entry={entry}
              dragData={dragRowData(getItemProps(id, index, dragLabel))}
              handleProps={getHandleProps(id, index, dragLabel)}
              isDragged={activeDrag?.id === id}
              isOpen={openEntries.isOpen(id)}
              isSelected={openEntries.selectedId === id}
              onToggle={() => openEntries.toggle(sectionId, id)}
              onFocusInside={() => openEntries.focus(sectionId, id)}
              onToggleHidden={() => toggleHidden(id)}
              onRemove={() => onRemove(entry)}
              onMoveUp={index > 0 ? () => moveSectionItem(sectionId, id, 'up') : undefined}
              onMoveDown={index < entries.length - 1 ? () => moveSectionItem(sectionId, id, 'down') : undefined}
            >
              {renderForm(id)}
            </EntryCard>
          );
        })}
      </ul>
      {activeDrag ? <DragDropIndicator topPx={activeDrag.indicatorTopPx} /> : null}
      {activeDrag ? <DragGhostChip label={activeDrag.label} x={activeDrag.pointerX} y={activeDrag.pointerY} /> : null}
    </div>
  );
}
