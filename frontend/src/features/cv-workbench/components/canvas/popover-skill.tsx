'use client';

import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { InputChip } from '@/components/chip';
import { IconButton } from '@/components/icon-button';
import { SegmentedButton } from '@/components/segmented-button';
import { TextField } from '@/components/text-field';
import type { CvDetail } from '@/contracts/cv.contract';
import { levelToProficiency, resolveSkillLevel } from '@/lib/pdf-engine/template-specs';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { skillEntryId } from '../../lib/editor-selection';
import { parseCommaList } from '../../lib/inline-field-binding';
import styles from './pdf-composite-popover.module.css';

type Skill = CvDetail['content']['skills'][number];

const LEVELS = ['1', '2', '3', '4', '5'].map((id) => ({ id, label: id }));

function patchSkill(
  builder: UseCvBuilderReturn,
  itemId: string,
  coalesceKey: string,
  update: (skill: Skill) => Skill
) {
  builder.applyInlinePatch(`${coalesceKey}:${itemId}`, (prev) => {
    const at = prev.content.skills.findIndex((skill, index) => skillEntryId(skill, index) === itemId);
    const skills = prev.content.skills.map((skill, index) => (index === at ? update(skill) : skill));
    return { ...prev, content: { ...prev.content, skills } };
  });
}

interface SkillFieldProps {
  builder: UseCvBuilderReturn;
  itemId: string;
}

export function SkillNameField({ builder, itemId }: SkillFieldProps) {
  const t = useTranslations('workbench.canvas');
  const skill = builder.cv.content.skills.find((entry, index) => skillEntryId(entry, index) === itemId);
  return skill ? (
    <TextField
      label={t('skillGroupName')}
      value={skill.name}
      onChange={(name) => patchSkill(builder, itemId, 'skill-name', (entry) => ({ ...entry, name }))}
    />
  ) : null;
}

export function SkillFields({ builder, itemId }: SkillFieldProps) {
  const t = useTranslations('workbench.canvas');
  const [draft, setDraft] = useState('');
  const skill = builder.cv.content.skills.find((entry, index) => skillEntryId(entry, index) === itemId);

  const addKeywords = () => {
    const added = parseCommaList(draft);
    setDraft('');
    if (added.length === 0) return;
    patchSkill(builder, itemId, `skill-kw-add:${Date.now()}`, (entry) => ({
      ...entry,
      keywords: [...(entry.keywords ?? []), ...added],
    }));
  };

  // A press outside or Escape closes the card before the field can lose the focus: keywords that
  // were typed are still added.
  const addTyped = useRef(addKeywords);
  useEffect(() => {
    addTyped.current = addKeywords;
  });
  useEffect(() => () => addTyped.current(), []);

  if (!skill) return null;
  const keywords = skill.keywords ?? [];
  const level = resolveSkillLevel(skill)?.level;

  return (
    <>
      <SkillNameField builder={builder} itemId={itemId} />
      <div className={styles.group}>
        <span className={styles.groupLabel}>
          {t('skillLevel')}
          {level ? ` (${level}/5)` : null}
        </span>
        <SegmentedButton
          aria-label={t('skillLevel')}
          items={LEVELS}
          selectedKeys={level ? [String(level)] : []}
          onSelectionChange={([key]) =>
            patchSkill(builder, itemId, `skill-lvl:${key}`, (entry) => ({
              ...entry,
              level: Number(key),
              proficiency: levelToProficiency(Number(key)),
            }))
          }
        />
      </div>
      {keywords.length > 0 ? (
        <div className={styles.chips}>
          {keywords.map((keyword, index) => (
            <InputChip
              key={`${keyword}-${index}`}
              removeLabel={`${t('delete')} ${keyword}`}
              onRemove={() =>
                patchSkill(builder, itemId, `skill-kw-rm:${index}:${Date.now()}`, (entry) => ({
                  ...entry,
                  keywords: (entry.keywords ?? []).filter((_, at) => at !== index),
                }))
              }
            >
              {keyword}
            </InputChip>
          ))}
        </div>
      ) : null}
      <TextField
        label={t('keywordsCsv')}
        value={draft}
        onChange={setDraft}
        onBlur={addKeywords}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          event.preventDefault();
          addKeywords();
        }}
        trailing={
          <IconButton aria-label={t('add')} isDisabled={!draft.trim()} onPress={addKeywords}>
            <Plus />
          </IconButton>
        }
      />
    </>
  );
}
