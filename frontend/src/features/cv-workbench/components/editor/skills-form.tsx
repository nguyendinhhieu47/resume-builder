'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';

import type { Skill } from '@/contracts/cv.contract';
import { levelToProficiency, resolveSkillLevel } from '@/lib/pdf-engine/template-specs';

import { findSkillGroup } from '../../lib/skill-group';
import { FormField, FormSelect } from './form-field';
import { FormGrid } from './form-grid';
import type { EntryFormProps } from './form-types';
import { TagInput } from './tag-input';

const LEVELS = [
  { id: '1', name: 'levelBeginner' },
  { id: '2', name: 'levelBeginner' },
  { id: '3', name: 'levelIntermediate' },
  { id: '4', name: 'levelAdvanced' },
  { id: '5', name: 'levelExpert' },
] as const;

export function SkillsForm({ builder, entryId }: EntryFormProps) {
  const t = useTranslations('workbench.skills');
  const levels = useMemo(() => LEVELS.map(({ id, name }) => ({ id, label: `${id}/5 · ${t(name)}` })), [t]);
  const group = findSkillGroup(builder.cv, entryId);
  if (!group) return null;
  const update = (change: (group: Skill) => Partial<Skill>) =>
    builder.patchSkill(entryId, change);

  return (
    <FormGrid>
      <FormField
        label={t('categoryName')}
        placeholder={t('categoryPlaceholder')}
        value={group.name}
        onChange={(name) => update(() => ({ name }))}
      />
      <FormSelect
        label={t('proficiency')}
        placeholder={t('proficiency')}
        items={levels}
        selectedKey={(resolveSkillLevel(group)?.level.toString() as (typeof LEVELS)[number]['id'] | undefined) ?? null}
        onSelectionChange={(id) => update(() => ({ level: Number(id), proficiency: levelToProficiency(Number(id)) }))}
      />
      <TagInput
        entryId={entryId}
        getOwner={builder.getOwner}
        label={t('skillsAndTools')}
        placeholder={t('toolsPlaceholder')}
        tags={group.keywords ?? []}
        onAdd={(added) => update(({ keywords }) => ({ keywords: [...(keywords ?? []), ...added] }))}
        onRemove={(index) => update(({ keywords }) => ({ keywords: keywords.filter((_, i) => i !== index) }))}
      />
    </FormGrid>
  );
}
