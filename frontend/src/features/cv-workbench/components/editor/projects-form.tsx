'use client';

import { useLocale, useTranslations } from 'next-intl';

import type { ProjectEntry } from '@/contracts/cv.contract';
import { getIndustryCopy } from '@/lib/resume-presets';

import { BulletEditor } from './bullet-editor';
import { FormField } from './form-field';
import { FormGrid, wideField } from './form-grid';
import type { EntryFormProps } from './form-types';
import { TagInput } from './tag-input';
import { useWritingHints } from './writing-hints';

/** Projects, campaigns, case studies or publications: the industry of the CV names the fields. */
export function ProjectsForm({ builder, entryId }: EntryFormProps) {
  const locale = useLocale();
  const t = useTranslations('workbench.projects');
  const tExperience = useTranslations('workbench.experience');
  const entry = builder.cv.content.projects.find(({ id }) => id === entryId);
  const descriptionHints = useWritingHints(entry?.description ?? '', 'projectDescription');
  if (!entry) return null;
  const copy = getIndustryCopy(builder.cv.designConfig?.industry, locale);
  const tags = entry.technologies ?? [];
  const update = (updates: Partial<ProjectEntry>) => builder.updateProject(entryId, updates);

  return (
    <>
      <FormGrid>
        <FormField
          className={wideField}
          label={copy.projectNameLabel}
          placeholder={copy.projectNamePlaceholder}
          value={entry.name}
          onChange={(name) => update({ name })}
        />
        <FormField
          className={wideField}
          label={t('url')}
          placeholder={t('urlPlaceholder')}
          value={entry.url ?? ''}
          onChange={(url) => update({ url })}
        />
        <FormField
          className={wideField}
          label={t('sourceUrl')}
          placeholder={t('urlPlaceholder')}
          value={entry.sourceUrl ?? ''}
          onChange={(sourceUrl) => update({ sourceUrl })}
        />
        <FormField
          className={wideField}
          label={t('description')}
          placeholder={t('descriptionPlaceholder')}
          supportingText={descriptionHints}
          value={entry.description ?? ''}
          onChange={(description) => update({ description })}
        />
        <TagInput
          entryId={entryId}
          getOwner={builder.getOwner}
          label={copy.projectTagsLabel}
          placeholder={copy.projectTagsPlaceholder}
          tags={tags}
          onAdd={(added) => update({ technologies: [...tags, ...added] })}
          onRemove={(index) => update({ technologies: tags.filter((_, i) => i !== index) })}
        />
      </FormGrid>
      <BulletEditor
        title={t('contributions')}
        hint={tExperience('bulletHint')}
        bullets={entry.highlights ?? []}
        placeholder={copy.projectBulletPlaceholder}
        addLabel={t('addBullet')}
        hasAdvice
        onChange={(highlights) => update({ highlights })}
        onReorder={(from, to) => builder.reorderEntryHighlights('projects', entryId, from, to)}
      />
    </>
  );
}
