'use client';

import { memo, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { InputChip } from '@/components/chip';
import { TextField, type TextFieldProps } from '@/components/text-field';

import type { WorkOwner } from '@/lib/workspace/work-owner';

import { endsTag, splitTags } from '../../lib/tags';
import { useLatestCallback } from './form-field';
import { wideField } from './form-grid';
import { useFocusAfter } from './use-focus-after';
import { usePendingKeywords } from './use-pending-keywords';
import styles from './tag-input.module.css';

interface TagInputProps {
  entryId: string;
  /** Of the open CV: what is typed and not added goes with their work. */
  getOwner: () => WorkOwner;
  label: string;
  placeholder: string;
  tags: readonly string[];
  /** Several for a list with commas; they are one step for Undo. */
  onAdd: (tags: string[]) => void;
  onRemove: (index: number) => void;
}

/** An Enter that only confirms what an input method suggests; Safari marks it by the key code. */
const isComposing = ({ nativeEvent }: { nativeEvent: KeyboardEvent }) =>
  nativeEvent.isComposing || nativeEvent.keyCode === 229;

interface TagsProps extends Pick<TagInputProps, 'label' | 'tags'> {
  onRemove: (index: number) => void;
}

/** Memoized: a group can have dozens, and they stay the same while someone types. */
const Tags = memo(function Tags({ label, tags, onRemove }: TagsProps) {
  const t = useTranslations('workbench.skills');

  return (
    <ul className={styles.tags} aria-label={label}>
      {tags.map((tag, index) => (
        // By place as well: the same text can be there twice.
        <li key={`${index} ${tag}`}>
          <InputChip removeLabel={t('removeKeyword', { keyword: tag })} onRemove={() => onRemove(index)}>
            {tag}
          </InputChip>
        </li>
      ))}
    </ul>
  );
});

/** A list of short texts and the field that adds to it. Leaving the field adds what is typed. */
export function TagInput({ onAdd, onRemove, ...props }: TagInputProps) {
  return <MemoTagInput {...props} onAdd={useLatestCallback(onAdd)} onRemove={useLatestCallback(onRemove)} />;
}

const MemoTagInput = memo(function MemoTagInput({
  entryId,
  getOwner,
  label,
  placeholder,
  tags,
  onAdd,
  onRemove,
}: TagInputProps) {
  const t = useTranslations('workbench.skills');
  const rootRef = useRef<HTMLDivElement>(null);
  const { pending, setPending, addPending, addOnBlur } = usePendingKeywords((_id, text) => {
    const added = splitTags(text);
    if (added.length > 0) onAdd(added);
  }, getOwner);
  const focusAfter = useFocusAfter(tags);

  const handleKeyDown: TextFieldProps['onKeyDown'] = (event) => {
    if (isComposing(event)) return;
    const { value, selectionStart } = event.currentTarget as HTMLInputElement;
    const isComma = event.key === ',' && selectionStart === value.length && endsTag(value);
    if (event.key !== 'Enter' && !isComma) return;
    event.preventDefault();
    addPending(entryId);
  };

  const removeTag = useLatestCallback((index: number) => {
    // Not after a tap: focusing the field would open the keyboard.
    if (document.activeElement?.matches(':focus-visible')) {
      focusAfter(() => {
        // `:scope`, because the card around this is a list item too.
        const buttons = rootRef.current?.querySelectorAll<HTMLElement>(':scope li button');
        return buttons?.[Math.min(index, buttons.length - 1)] ?? rootRef.current?.querySelector('input');
      });
    }
    onRemove(index);
  });

  return (
    <div ref={rootRef} className={wideField}>
      <TextField
        label={label}
        placeholder={placeholder}
        supportingText={t('keywordHint')}
        value={pending[entryId] ?? ''}
        onChange={(text) => setPending(entryId, text)}
        onKeyDown={handleKeyDown}
        onBlur={(event) => addOnBlur(entryId, event)}
        trailing={
          <Button variant="text" onPress={() => addPending(entryId)}>
            {t('add')}
          </Button>
        }
      />
      {tags.length > 0 ? <Tags label={label} tags={tags} onRemove={removeTag} /> : null}
    </div>
  );
});
