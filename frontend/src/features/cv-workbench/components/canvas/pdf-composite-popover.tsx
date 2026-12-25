'use client';

/**
 * @file pdf-composite-popover.tsx
 * @description The card beside a field that is more than one line of text: contacts, dates, a
 * skill's level, or all fields of an entry.
 */

import { useEffect, useId, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import type { PdfFieldPopoverKind } from '@/lib/pdf-engine/page-map';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import type { ListSectionId } from '../../lib/editor-selection';
import { popoverPlacement, type PxRect } from './canvas-geometry';
import styles from './pdf-composite-popover.module.css';
import { ItemDetails } from './pdf-popover-item-details';
import { ContactFields } from './popover-contacts';
import { EntryDates } from './popover-dates';
import { DegreeFields, LanguageFields, RefereeContactFields, RefereeRoleFields } from './popover-fields';
import { SkillFields } from './popover-skill';

export type CompositePopoverSpec =
  | { mode: 'field'; popoverKind: PdfFieldPopoverKind; sectionId?: string; itemId?: string }
  | { mode: 'item-details'; sectionId: ListSectionId; itemId: string };

interface PdfCompositePopoverProps {
  spec: CompositePopoverSpec;
  anchorRect: PxRect;
  /** Size of the page stack the card lies in. */
  stack: { width: number; height: number };
  builder: UseCvBuilderReturn;
  /** Every change is in the CV already, so closing keeps it. */
  onClose: () => void;
}

const TITLE_KEYS = {
  contacts: 'contactsPopoverTitle',
  dates: 'datesPopoverTitle',
  'skill-visual': 'skillPopoverTitle',
  'edu-degree': 'educationPopoverTitle',
  language: 'languagePopoverTitle',
  'ref-role': 'refRolePopoverTitle',
  'ref-contact': 'refContactPopoverTitle',
} as const satisfies Record<PdfFieldPopoverKind, string>;

function FieldBody({
  spec,
  builder,
}: {
  spec: Extract<CompositePopoverSpec, { mode: 'field' }>;
  builder: UseCvBuilderReturn;
}) {
  const { popoverKind, sectionId = '', itemId = '' } = spec;
  switch (popoverKind) {
    case 'contacts':
      return <ContactFields builder={builder} />;
    case 'dates':
      return <EntryDates builder={builder} sectionId={sectionId} itemId={itemId} />;
    case 'skill-visual':
      return <SkillFields builder={builder} itemId={itemId} />;
    case 'edu-degree':
      return <DegreeFields builder={builder} itemId={itemId} />;
    case 'language':
      return <LanguageFields builder={builder} itemId={itemId} />;
    case 'ref-role':
      return <RefereeRoleFields builder={builder} itemId={itemId} />;
    case 'ref-contact':
      return <RefereeContactFields builder={builder} itemId={itemId} />;
  }
}

export function PdfCompositePopover({ spec, anchorRect, stack, builder, onClose }: PdfCompositePopoverProps) {
  const t = useTranslations('workbench.canvas');
  const titleId = useId();
  const card = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const element = card.current;
    if (!element) return;
    // An open list of the card lies outside of it and closes itself first.
    const hasOpenList = () => element.querySelector('[aria-expanded="true"]') !== null;
    const handlePointerDown = (event: PointerEvent) => {
      if (!element.contains(event.target as Node) && !hasOpenList()) close.current();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || hasOpenList()) return;
      event.preventDefault();
      close.current();
    };
    window.addEventListener('pointerdown', handlePointerDown, true);
    // In the capture phase: the fields keep Escape for themselves.
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, []);

  useEffect(() => {
    const element = card.current;
    const opener = document.activeElement as HTMLElement | null;
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: 'nearest' });
    return () => {
      // Not when the press that closed the card has put the focus somewhere else.
      if (document.activeElement === document.body || element?.contains(document.activeElement)) {
        opener?.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <div
      ref={card}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={styles.card}
      style={popoverPlacement(anchorRect, stack)}
    >
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {t(spec.mode === 'item-details' ? 'detailsPopoverTitle' : TITLE_KEYS[spec.popoverKind])}
        </h2>
        <Button size="s" onPress={onClose}>
          {t('done')}
        </Button>
      </div>
      <div className={styles.body}>
        {spec.mode === 'item-details' ? (
          <ItemDetails builder={builder} sectionId={spec.sectionId} itemId={spec.itemId} />
        ) : (
          <FieldBody spec={spec} builder={builder} />
        )}
      </div>
    </div>
  );
}
