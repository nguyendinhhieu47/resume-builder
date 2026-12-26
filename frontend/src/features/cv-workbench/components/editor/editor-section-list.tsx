'use client';

import { useRef, useState } from 'react';
import { ChevronRight, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button as AriaButton } from 'react-aria-components/Button';

import { Avatar, initials } from '@/components/avatar';
import { Shape } from '@/components/shape';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { usePointerReorder } from '../../hooks/use-pointer-reorder';
import { DragDropIndicator, DragGhostChip, dragRowData } from './drag-visuals';
import type { BodySectionId, SectionMeta } from './section-meta';
import { SectionRow } from './section-row';
import styles from './editor-section-list.module.css';

const AVATAR_SIZE = 48;

interface EditorSectionListProps {
  builder: UseCvBuilderReturn;
  sections: SectionMeta[];
  onOpenBasics: () => void;
  onOpen: (id: BodySectionId) => void;
  onAdd: (id: BodySectionId) => void;
}

/** What a CV is made of: the person, then the sections in the order of the CV. */
export function EditorSectionList({ builder, sections, onOpenBasics, onOpen, onAdd }: EditorSectionListProps) {
  const { cv, moveSectionOrder, reorderSectionOrder, updateCustomSectionTitle } = builder;
  const t = useTranslations('workbench.sections');
  const [renamedId, setRenamedId] = useState<BodySectionId | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const order = sections.map((section) => section.id);

  const { activeDrag, getItemProps, getHandleProps } = usePointerReorder<BodySectionId>({
    itemIds: order,
    listRef,
    disabled: renamedId !== null,
    onReorder: (id, _from, to) => reorderSectionOrder(id, to, order),
  });

  return (
    <div className={styles.overview} data-tour="sections">
      <BasicsCard info={cv.content.personalInfo} onPress={onOpenBasics} />

      <h2 className={styles.heading}>{t('listTitle')}</h2>
      <div ref={listRef} className={styles.listBox}>
        <ul className={styles.list}>
          {sections.map((section, index) => {
            const { id, label } = section;
            return (
              <SectionRow
                key={id}
                section={section}
                customTitle={cv.designConfig?.sectionTitles?.[id]}
                dragData={dragRowData(getItemProps(id, index, label))}
                handleProps={getHandleProps(id, index, label)}
                isDragged={activeDrag?.id === id}
                isRenaming={renamedId === id}
                onRenamingChange={(isRenaming) => setRenamedId(isRenaming ? id : null)}
                onRename={(title) => updateCustomSectionTitle(id, title)}
                onOpen={() => onOpen(id)}
                onAdd={() => onAdd(id)}
                onMoveUp={index > 0 ? () => moveSectionOrder(id, 'up', order) : undefined}
                onMoveDown={index < order.length - 1 ? () => moveSectionOrder(id, 'down', order) : undefined}
              />
            );
          })}
        </ul>
        {activeDrag ? <DragDropIndicator topPx={activeDrag.indicatorTopPx} /> : null}
      </div>
      {activeDrag ? <DragGhostChip label={activeDrag.label} x={activeDrag.pointerX} y={activeDrag.pointerY} /> : null}
    </div>
  );
}

interface BasicsCardProps {
  info: UseCvBuilderReturn['cv']['content']['personalInfo'];
  onPress: () => void;
}

function BasicsCard({ info, onPress }: BasicsCardProps) {
  const t = useTranslations('workbench.sections');
  const name = info.fullName.trim();

  return (
    <AriaButton className={styles.basics} data-section-id="basics" onPress={onPress}>
      {/* The name is written beside it. */}
      <span aria-hidden="true" className={styles.avatar}>
        {info.avatar ? (
          <Avatar name={name} src={info.avatar} shape="soft-burst" size={AVATAR_SIZE} />
        ) : (
          <Shape name="soft-burst" size={AVATAR_SIZE} className={styles.initials}>
            {initials(name) || <UserRound />}
          </Shape>
        )}
      </span>
      <span className={styles.basicsText}>
        <span className={styles.basicsTitle}>{name || t('basics')}</span>
        <span className={styles.basicsDetail}>{name ? t('basics') : t('basicsDesc')}</span>
      </span>
      <ChevronRight aria-hidden="true" className={styles.chevron} />
    </AriaButton>
  );
}
