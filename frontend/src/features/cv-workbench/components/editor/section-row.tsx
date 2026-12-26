'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { ArrowDown, ArrowUp, Check, EllipsisVertical, Pencil } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button as AriaButton } from 'react-aria-components/Button';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { MenuButton } from '@/components/menu';
import { TextField } from '@/components/text-field';
import { cx } from '@/lib/cx';

import type { DragHandleProps } from '../../hooks/use-pointer-reorder';
import { DragHandle, type DragRowData } from './drag-visuals';
import type { SectionMeta } from './section-meta';
import styles from './editor-section-list.module.css';

interface SectionRowProps {
  section: SectionMeta;
  /** The user's own name for the section, as typed. */
  customTitle: string | undefined;
  dragData: DragRowData;
  handleProps: DragHandleProps;
  isDragged: boolean;
  isRenaming: boolean;
  onRenamingChange: (isRenaming: boolean) => void;
  /** Runs on every keystroke: nothing is left to save when the field closes. */
  onRename: (title: string) => void;
  onOpen: () => void;
  onAdd: () => void;
  /** Left out where the row cannot go further. */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}

export function SectionRow({
  section,
  customTitle,
  dragData,
  handleProps,
  isDragged,
  isRenaming,
  onRenamingChange,
  onRename,
  onOpen,
  onAdd,
  onMoveUp,
  onMoveDown,
}: SectionRowProps) {
  const { id, label, defaultLabel, icon, count, addLabel } = section;
  const t = useTranslations('workbench.sections');
  const rowRef = useRef<HTMLLIElement>(null);
  const isEmpty = count === 0;

  const finishRenaming = () => {
    onRenamingChange(false);
    // The field is about to go; the row it named takes the focus.
    requestAnimationFrame(() => rowRef.current?.querySelector<HTMLElement>('[data-row-main]')?.focus());
  };

  return (
    <li {...dragData} ref={rowRef} className={cx(styles.row, isDragged && styles.dragged)} data-section-id={id}>
      <DragHandle {...handleProps} label={t('dragToReorder')} />
      {isRenaming ? (
        <RenameField
          value={customTitle ?? null}
          defaultLabel={defaultLabel}
          initial={label}
          onChange={onRename}
          onDone={finishRenaming}
        />
      ) : (
        <AriaButton className={styles.main} data-row-main="" onPress={onOpen}>
          <span className={cx(styles.icon, isEmpty && styles.emptyIcon)} aria-hidden="true">
            {icon}
          </span>
          <span className={styles.text}>
            <span className={styles.title}>{label}</span>
            {isEmpty ? <span className={styles.detail}>{t('empty')}</span> : null}
          </span>
          {isEmpty ? null : <span className={styles.count}>{count}</span>}
        </AriaButton>
      )}
      {isEmpty && !isRenaming ? (
        <Button variant="tonal" size="s" aria-label={addLabel} className={styles.add} onPress={onAdd}>
          {t('add')}
        </Button>
      ) : null}
      <MenuButton
        aria-label={t('actionsOf', { title: label })}
        placement="bottom end"
        items={[
          { id: 'rename', label: t('rename'), icon: <Pencil />, onAction: () => onRenamingChange(true) },
          { id: 'up', label: t('moveUp'), icon: <ArrowUp />, isDisabled: !onMoveUp, onAction: onMoveUp },
          { id: 'down', label: t('moveDown'), icon: <ArrowDown />, isDisabled: !onMoveDown, onAction: onMoveDown },
        ]}
        trigger={
          <IconButton aria-label={t('actionsOf', { title: label })}>
            <EllipsisVertical />
          </IconButton>
        }
      />
    </li>
  );
}

interface RenameFieldProps {
  value: string | null;
  initial: string;
  defaultLabel: string;
  onChange: (title: string) => void;
  onDone: () => void;
}

function RenameField({ value, initial, defaultLabel, onChange, onDone }: RenameFieldProps) {
  const t = useTranslations('workbench.sections');
  // An empty name is not stored, so that the CV prints the usual one; the field still shows it empty.
  const [isCleared, setCleared] = useState(false);

  const handleKeyDown = (event: KeyboardEvent) => {
    // Enter also ends a Japanese, Chinese or Korean composition.
    if (event.nativeEvent.isComposing) return;
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    // Taken: nothing else closes on it.
    if (event.key === 'Escape') event.preventDefault();
    onDone();
  };

  return (
    <div className={styles.rename}>
      <TextField
        autoFocus
        label={t('sectionName')}
        placeholder={defaultLabel}
        value={value ?? (isCleared ? '' : initial)}
        onChange={(title) => {
          setCleared(!title.trim());
          onChange(title);
        }}
        onKeyDown={handleKeyDown}
        className={styles.renameField}
      />
      <IconButton variant="filled" aria-label={t('renameDone')} onPress={onDone}>
        <Check />
      </IconButton>
    </div>
  );
}
