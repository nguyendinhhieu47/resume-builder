'use client';

import { memo } from 'react';
import { ArrowDown, ArrowUp, Check, EllipsisVertical, Lightbulb, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Badge } from '@/components/badge';
import { IconButton } from '@/components/icon-button';
import { MenuButton } from '@/components/menu';
import { TextField } from '@/components/text-field';
import { cx } from '@/lib/cx';
import type { LintField } from '@/lib/writing-rules/types';

import type { usePointerReorder } from '../../hooks/use-pointer-reorder';
import { bulletAdvice } from '../../lib/bullet-advice';
import { DragHandle, dragRowData } from './drag-visuals';
import { useWritingHints } from './writing-hints';
import styles from './bullet-editor.module.css';

export interface BulletActions {
  edit: (index: number, text: string) => void;
  move: (from: number, to: number) => void;
  remove: (index: number) => void;
}

interface BulletRowProps extends Pick<ReturnType<typeof usePointerReorder<string>>, 'getItemProps' | 'getHandleProps'> {
  index: number;
  isLast: boolean;
  text: string;
  placeholder: string;
  hasAdvice: boolean;
  lintField: LintField;
  isDragged: boolean;
  actions: BulletActions;
}

function Advice({ text }: { text: string }) {
  const t = useTranslations('workbench.experience');
  const advice = bulletAdvice(text);
  if (!advice) return null;
  const isDone = advice.result !== 'needsMetric';

  return (
    <span className={styles.advice}>
      <Badge status={isDone ? 'success' : 'attention'} className={styles.badge}>
        {isDone ? <Check aria-hidden="true" /> : <Lightbulb aria-hidden="true" />}
        {t(`advice.${advice.result}`)}
      </Badge>
      {advice.needsVerb ? <span>{t('advice.needsVerb', { verbs: t('advice.verbs') })}</span> : null}
    </span>
  );
}

interface BulletMenuProps extends Pick<BulletRowProps, 'index' | 'isLast' | 'actions'> {
  name: string;
}

const BulletMenu = memo(function BulletMenu({ name, index, isLast, actions }: BulletMenuProps) {
  const tSections = useTranslations('workbench.sections');
  const menuLabel = tSections('actionsOf', { title: name });

  return (
    <MenuButton
      aria-label={menuLabel}
      placement="bottom end"
      items={[
        {
          id: 'up',
          label: tSections('moveUp'),
          icon: <ArrowUp />,
          isDisabled: index === 0,
          onAction: () => actions.move(index, index - 1),
        },
        {
          id: 'down',
          label: tSections('moveDown'),
          icon: <ArrowDown />,
          isDisabled: isLast,
          onAction: () => actions.move(index, index + 1),
        },
        { kind: 'divider', id: 'divider' },
        {
          id: 'remove',
          label: tSections('remove'),
          icon: <Trash2 />,
          isDanger: true,
          onAction: () => actions.remove(index),
        },
      ]}
      trigger={
        <IconButton aria-label={menuLabel}>
          <EllipsisVertical />
        </IconButton>
      }
    />
  );
});

/** Memoized, so that typing in one bullet does not render the others again. */
export const BulletRow = memo(function BulletRow({
  index,
  isLast,
  text,
  placeholder,
  hasAdvice,
  lintField,
  isDragged,
  actions,
  getItemProps,
  getHandleProps,
}: BulletRowProps) {
  const t = useTranslations('workbench.experience');
  const tSections = useTranslations('workbench.sections');
  const id = String(index);
  const name = t('bulletName', { number: index + 1 });
  const dragLabel = text.trim() || name;
  const advice = hasAdvice && text.trim() ? <Advice text={text} /> : null;
  const hints = useWritingHints(text, lintField);

  return (
    <li {...dragRowData(getItemProps(id, index, dragLabel))} className={cx(styles.row, isDragged && styles.dragged)}>
      <DragHandle
        {...getHandleProps(id, index, dragLabel)}
        className={styles.handle}
        label={tSections('dragBullet')}
      />
      <TextField
        className={styles.field}
        label={name}
        hideLabel
        multiline
        rows={1}
        placeholder={placeholder}
        // Read out with the field.
        supportingText={
          advice || hints ? (
            <>
              {advice}
              {hints}
            </>
          ) : null
        }
        value={text}
        onChange={(next) => actions.edit(index, next)}
      />
      <BulletMenu name={name} index={index} isLast={isLast} actions={actions} />
    </li>
  );
});
