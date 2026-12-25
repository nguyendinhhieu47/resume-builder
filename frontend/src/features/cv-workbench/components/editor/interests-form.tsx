'use client';

import { useTranslations } from 'next-intl';

import { FormField } from './form-field';
import { FormGrid, wideField } from './form-grid';
import type { EntryFormProps } from './form-types';
import { TagInput } from './tag-input';

export function InterestsForm({ builder, entryId }: EntryFormProps) {
  const t = useTranslations('workbench.interests');
  const entry = builder.cv.content.interests?.find(({ id }) => id === entryId);
  if (!entry) return null;
  const tags = entry.keywords ?? [];
  const add = (added: string[]) => {
    const fresh = [...new Set(added)].filter((tag) => !tags.includes(tag));
    if (fresh.length > 0) builder.updateInterest(entryId, { keywords: [...tags, ...fresh] });
  };

  return (
    <FormGrid>
      <FormField
        className={wideField}
        label={t('name')}
        placeholder={t('namePlaceholder')}
        value={entry.name}
        onChange={(name) => builder.updateInterest(entryId, { name })}
      />
      <TagInput
        entryId={entryId}
        getOwner={builder.getOwner}
        label={t('keywordsLabel')}
        placeholder={t('keywordsPlaceholder')}
        tags={tags}
        onAdd={add}
        onRemove={(index) => builder.updateInterest(entryId, { keywords: tags.filter((_, i) => i !== index) })}
      />
    </FormGrid>
  );
}
