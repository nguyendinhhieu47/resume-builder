'use client';

import { useId, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, EllipsisVertical, Eye, EyeOff, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button as AriaButton } from 'react-aria-components/Button';

import { Badge } from '@/components/badge';
import { IconButton } from '@/components/icon-button';
import { MenuButton } from '@/components/menu';
import { Tooltip } from '@/components/tooltip';
import { cx } from '@/lib/cx';

import type { DragHandleProps } from '../../hooks/use-pointer-reorder';
import type { EntryRow } from '../../lib/entry-rows';
import { DragHandle, type DragRowData } from './drag-visuals';
import formStyles from './editor-forms.module.css';
import styles from './editor-entry-list.module.css';

interface EntryCardProps {
  entry: EntryRow;
  dragData: DragRowData;
  handleProps: DragHandleProps;
  isDragged: boolean;
  isOpen: boolean;
  isSelected: boolean;
  onToggle: () => void;
  onFocusInside: () => void;
  onToggleHidden: () => void;
  onRemove: () => void;
  /** Left out where the entry cannot go further. */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  /** The form, shown while the card is open. */
  children: ReactNode;
}

export function EntryCard({
  entry,
  dragData,
  handleProps,
  isDragged,
  isOpen,
  isSelected,
  onToggle,
  onFocusInside,
  onToggleHidden,
  onRemove,
  onMoveUp,
  onMoveDown,
  children,
}: EntryCardProps) {
  const t = useTranslations('workbench.sections');
  const bodyId = useId();
  const title = entry.title || t('drillUntitled');
  const hideLabel = t(entry.isHidden ? 'show' : 'hide');

  return (
    <li
      {...dragData}
      data-entry-id={entry.id}
      className={cx(
        styles.card,
        isOpen && styles.open,
        isSelected && styles.selected,
        entry.isHidden && styles.hidden,
        isDragged && styles.dragged,
      )}
    >
      <div className={styles.header}>
        <DragHandle {...handleProps} label={t('dragToReorder')} />
        <h3 className={styles.heading}>
          <AriaButton
            className={styles.toggle}
            aria-expanded={isOpen}
            aria-controls={isOpen ? bodyId : undefined}
            data-entry-toggle=""
            onPress={onToggle}
          >
            <span className={styles.text}>
              <span className={styles.title}>{title}</span>
              {entry.detail ? <span className={styles.detail}>{entry.detail}</span> : null}
              {entry.isHidden ? (
                <Badge status="neutral" className={styles.hiddenBadge}>
                  {t('drillHidden')}
                </Badge>
              ) : null}
            </span>
            <ChevronDown aria-hidden="true" className={styles.chevron} />
          </AriaButton>
        </h3>
        <Tooltip content={hideLabel}>
          <IconButton aria-label={`${hideLabel}: ${title}`} onPress={onToggleHidden}>
            {entry.isHidden ? <EyeOff /> : <Eye />}
          </IconButton>
        </Tooltip>
        <MenuButton
          aria-label={t('actionsOf', { title })}
          placement="bottom end"
          items={[
            { id: 'up', label: t('moveUp'), icon: <ArrowUp />, isDisabled: !onMoveUp, onAction: onMoveUp },
            { id: 'down', label: t('moveDown'), icon: <ArrowDown />, isDisabled: !onMoveDown, onAction: onMoveDown },
            { kind: 'divider', id: 'divider' },
            { id: 'remove', label: t('remove'), icon: <Trash2 />, isDanger: true, onAction: onRemove },
          ]}
          trigger={
            <IconButton aria-label={t('actionsOf', { title })}>
              <EllipsisVertical />
            </IconButton>
          }
        />
      </div>
      {isOpen ? (
        <div id={bodyId} className={cx(styles.body, formStyles.entryMode)} onFocusCapture={onFocusInside}>
          {children}
        </div>
      ) : null}
    </li>
  );
}
