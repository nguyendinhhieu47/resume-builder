'use client';

import { useEffect, useId, useMemo, useRef } from 'react';
import { Plus } from 'lucide-react';

import { Button } from '@/components/button';
import type { LintField } from '@/lib/writing-rules/types';

import { usePointerReorder } from '../../hooks/use-pointer-reorder';
import { BulletRow, type BulletActions } from './bullet-row';
import { DragDropIndicator, DragGhostChip } from './drag-visuals';
import { useFocusAfter } from './use-focus-after';
import styles from './bullet-editor.module.css';

interface BulletEditorProps {
  title: string;
  hint?: string;
  bullets: readonly string[];
  placeholder: string;
  addLabel: string;
  /** Says below each bullet what the check of the CV finds in it. */
  hasAdvice?: boolean;
  /** Which of the writing rules are for these bullets. */
  lintField?: LintField;
  onChange: (bullets: string[]) => void;
  onReorder: (from: number, to: number) => void;
}

/** The bullets of an entry: typed in place, dragged or moved by their menu into another order. */
export function BulletEditor({
  title,
  hint,
  bullets,
  placeholder,
  addLabel,
  hasAdvice = false,
  lintField = 'bullet',
  onChange,
  onReorder,
}: BulletEditorProps) {
  const titleId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const focusAfter = useFocusAfter(bullets);

  const latest = useRef({ bullets, onChange, onReorder });
  useEffect(() => {
    latest.current = { bullets, onChange, onReorder };
  });

  // The same object for good, or every row would render on each key press.
  const actions = useMemo<BulletActions>(() => {
    const focusMenu = (index: number) =>
      focusAfter(() => {
        const rows = boxRef.current?.querySelectorAll('li');
        return rows?.[Math.min(index, rows.length - 1)]?.querySelector('button') ?? addRef.current;
      });
    return {
      edit: (index, text) => latest.current.onChange(latest.current.bullets.map((old, i) => (i === index ? text : old))),
      move: (from, to) => {
        focusMenu(to);
        latest.current.onReorder(from, to);
      },
      remove: (index) => {
        focusMenu(index);
        latest.current.onChange(latest.current.bullets.filter((_, i) => i !== index));
      },
    };
  }, [focusAfter]);

  const { activeDrag, getItemProps, getHandleProps } = usePointerReorder<string>({
    itemIds: bullets.map((_, index) => String(index)),
    listRef: boxRef,
    onReorder: (_id, from, to) => onReorder(from, to),
  });

  const add = () => {
    // `:scope`, because the card around this is a list item too.
    focusAfter(() => boxRef.current?.querySelector<HTMLElement>(':scope li:last-child textarea'));
    onChange([...bullets, '']);
  };

  return (
    <div role="group" aria-labelledby={titleId} className={styles.group}>
      <h4 id={titleId} className={styles.title}>
        {title}
      </h4>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
      <div ref={boxRef} className={styles.box}>
        {bullets.length > 0 ? (
          <ul className={styles.list}>
            {bullets.map((bullet, index) => (
              <BulletRow
                // Bullets have no id of their own.
                key={index}
                index={index}
                isLast={index === bullets.length - 1}
                text={bullet}
                placeholder={placeholder}
                hasAdvice={hasAdvice}
                lintField={lintField}
                isDragged={activeDrag?.id === String(index)}
                actions={actions}
                getItemProps={getItemProps}
                getHandleProps={getHandleProps}
              />
            ))}
          </ul>
        ) : null}
        {activeDrag ? <DragDropIndicator topPx={activeDrag.indicatorTopPx} /> : null}
      </div>
      <Button ref={addRef} variant="text" icon={<Plus />} onPress={add}>
        {addLabel}
      </Button>
      {activeDrag ? <DragGhostChip label={activeDrag.label} x={activeDrag.pointerX} y={activeDrag.pointerY} /> : null}
    </div>
  );
}
