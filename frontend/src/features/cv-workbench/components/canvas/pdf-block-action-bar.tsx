'use client';

/**
 * @file pdf-block-action-bar.tsx
 * @description Actions of the selected block, on the page: add a bullet or an entry, open its
 * details, move, hide, delete, ask the AI. Plain buttons: the public CV page loads this file.
 */

import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { ResumeSectionOrderKey } from '@/contracts/cv.contract';
import type { PageMapNode } from '@/lib/pdf-engine/page-map';
import { cx } from '@/lib/cx';

import type { ListSectionId } from '../../lib/editor-selection';
import { isHighlightSection, type HighlightSectionId } from '../../lib/inline-field-binding';
import styles from './pdf-block-action-bar.module.css';
import type { BlockActions } from './use-block-actions';

export interface PdfBlockActionBarProps {
  node: PageMapNode;
  /** The block's section, and its title when it is an entry. */
  label: string;
  maxWidth: number;
  /** Icons only. */
  isCompact: boolean;
  actions: BlockActions;
  isHidden: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onAddBullet: (sectionId: HighlightSectionId, itemId: string) => void;
  onOpenDetails: (sectionId: ListSectionId, itemId: string, anchorNode: PageMapNode) => void;
}

const REORDERABLE_SECTIONS = new Set<string>([
  'summary',
  'experience',
  'projects',
  'education',
  'skills',
  'languages',
  'certifications',
  'awards',
  'volunteer',
  'interests',
  'references',
] satisfies ResumeSectionOrderKey[]);

const DETAIL_CAPABLE_SECTIONS = new Set<string>([
  'experience',
  'education',
  'projects',
  'volunteer',
  'certifications',
  'awards',
  'references',
  'skills',
] satisfies ListSectionId[]);

interface ActionProps {
  icon: ReactNode;
  /** The full name, with a verb. */
  name: string;
  /** Shorter words on the button; without them, or with `isIconOnly`, it is an icon only. */
  label?: string;
  isIconOnly?: boolean;
  isDisabled?: boolean;
  onPress: () => void;
}

function Action({ icon, name, label, isIconOnly = false, isDisabled = false, onPress }: ActionProps) {
  return (
    <button
      type="button"
      className={cx(styles.action, (isIconOnly || !label) && styles.iconOnly)}
      title={name}
      aria-label={name}
      // Not `disabled`: the button would lose the focus on the press that reaches the end.
      aria-disabled={isDisabled || undefined}
      // An open field keeps the focus, and is closed by the action itself where it has to be.
      onMouseDown={(event) => event.preventDefault()}
      onClick={isDisabled ? undefined : onPress}
    >
      {icon}
      {isIconOnly ? null : label}
    </button>
  );
}

export function PdfBlockActionBar({
  node,
  label,
  maxWidth,
  isCompact,
  actions,
  isHidden,
  canMoveUp,
  canMoveDown,
  onAddBullet,
  onOpenDetails,
}: PdfBlockActionBarProps) {
  const t = useTranslations('workbench.canvas');

  const itemActions = () => {
    if (node.kind !== 'item') return null;
    const { itemId } = node;
    const sectionId = node.sectionId as ListSectionId;
    return (
      <>
        {isHighlightSection(node.sectionId) ? (
          <Action
            icon={<Plus />}
            name={t('addBulletName')}
            label={t('addBullet')}
            isIconOnly={isCompact}
            onPress={() => onAddBullet(node.sectionId as HighlightSectionId, itemId)}
          />
        ) : null}
        {DETAIL_CAPABLE_SECTIONS.has(sectionId) ? (
          <Action
            icon={<SlidersHorizontal />}
            name={t('addDetailsName')}
            label={t('addDetails')}
            isIconOnly={isCompact}
            onPress={() => onOpenDetails(sectionId, itemId, node)}
          />
        ) : null}
        <Action
          icon={<ArrowUp />}
          name={t('moveItemUp')}
          isDisabled={!canMoveUp}
          onPress={() => actions.moveItem(sectionId, itemId, 'up')}
        />
        <Action
          icon={<ArrowDown />}
          name={t('moveItemDown')}
          isDisabled={!canMoveDown}
          onPress={() => actions.moveItem(sectionId, itemId, 'down')}
        />
        <Action
          icon={isHidden ? <EyeOff /> : <Eye />}
          name={t(isHidden ? 'showEntry' : 'hideEntry')}
          onPress={() => actions.toggleHide(sectionId, itemId)}
        />
        <Action
          icon={<Trash2 />}
          name={t('deleteEntry')}
          onPress={() => actions.deleteItem(sectionId, itemId)}
        />
      </>
    );
  };

  const sectionActions = () => {
    if (node.kind !== 'section') return null;
    const sectionKey = node.sectionId as ResumeSectionOrderKey;
    return (
      <>
        <Action
          icon={<Plus />}
          name={t('addEntryName')}
          label={t('addEntry')}
          isIconOnly={isCompact}
          onPress={() => actions.addItem(node.sectionId as ListSectionId)}
        />
        {REORDERABLE_SECTIONS.has(sectionKey) ? (
          <>
            <Action
              icon={<ArrowUp />}
              name={t('moveSectionUp')}
              isDisabled={!canMoveUp}
              onPress={() => actions.moveSection(sectionKey, 'up')}
            />
            <Action
              icon={<ArrowDown />}
              name={t('moveSectionDown')}
              isDisabled={!canMoveDown}
              onPress={() => actions.moveSection(sectionKey, 'down')}
            />
          </>
        ) : null}
      </>
    );
  };

  const { askAi } = actions;
  return (
    <div
      role="group"
      aria-label={label}
      className={cx(styles.bar, isCompact && styles.isCompact)}
      style={{ maxWidth }}
    >
      <span className={styles.label} title={label}>
        {label}
      </span>
      {itemActions()}
      {sectionActions()}
      {askAi ? (
        <Action
          icon={<Sparkles />}
          name={t('askAi')}
          label={t('askAi')}
          isIconOnly={isCompact}
          onPress={() => askAi(node)}
        />
      ) : null}
    </div>
  );
}
