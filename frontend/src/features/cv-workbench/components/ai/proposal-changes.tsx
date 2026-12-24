'use client';

import { useId, useState } from 'react';
import { ArrowRight, Minus, Plus, TextQuote } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/button';

import { useTemplateDisplay } from '../../hooks/use-template-display';
import { firstChanges, type ChangeGroup, type ChangeRow } from '../../lib/cv-changes';
import { getTemplateById } from '../../lib/templates';
import styles from './proposal-changes.module.css';
import hidden from './visually-hidden.module.css';

/** Fields whose values are keys of ours and not text of the person. */
const CHOICES = new Set([
  'gender', 'proficiency', 'fluency', 'fontFamily', 'sidebarPosition', 'skillStyle', 'avatarShape', 'industry', 'status',
]);
/** Lists whose items are sentences. */
const LINES = new Set(['highlights', 'paragraphs']);
const FIRST_ROWS = 8;
const SHORT = 28;

/** Turns a value into what the person would call it. */
function useValueText(): (field: string, value: unknown) => string {
  const t = useTranslations('workbench.ai');
  const locale = useLocale();
  const templateText = useTemplateDisplay();

  const nameOf = (group: 'values' | 'sections', key: string) => {
    const path = `${group}.${key}` as never;
    return t.has(path) ? t(path) : key;
  };
  const text = (field: string, value: unknown): string => {
    if (value === undefined || value === null || value === '') return t('values.empty');
    if (typeof value === 'boolean') return t(value ? 'values.yes' : 'values.no');
    if (typeof value === 'number') return field === 'marginMm' ? `${value} mm` : String(value);
    if (Array.isArray(value)) {
      if (value.length === 0) return t('values.empty');
      return value.map((item) => (field === 'sectionOrder' ? nameOf('sections', String(item)) : String(item))).join(LINES.has(field) ? '\n' : ', ');
    }
    if (typeof value === 'object') {
      return Object.entries(value).map(([key, item]) => `${nameOf('sections', key)}: ${String(item)}`).join('\n');
    }
    const word = String(value);
    if (word.startsWith('data:')) return t('fields.avatar');
    if (field === 'templateId') return templateText(getTemplateById(word)).name;
    if (field === 'paperSize') return word === 'a4' ? 'A4' : 'US Letter';
    if (field === 'documentLanguage') {
      return word === 'auto' ? t('values.auto') : (new Intl.DisplayNames(locale, { type: 'language' }).of(word) ?? word);
    }
    return CHOICES.has(field) ? nameOf('values', word) : word;
  };
  return text;
}

function RowText({ row }: { row: ChangeRow }) {
  const t = useTranslations('workbench.ai');
  const textOf = useValueText();
  const before = row.kind === 'added' ? null : textOf(row.field, row.before);
  const after = row.kind === 'removed' || row.kind === 'original' ? null : textOf(row.field, row.after);

  if (before !== null && after !== null && before.length <= SHORT && after.length <= SHORT) {
    return (
      <p className={styles.short}>
        <span className={hidden.hidden}>{t('changeBefore')}: </span>
        <span className={styles.old}>{before}</span>
        <ArrowRight aria-hidden="true" />
        <span className={hidden.hidden}>{t('changeAfter')}: </span>
        <span className={styles.next} data-status="success">{after}</span>
      </p>
    );
  }
  return (
    <>
      {before !== null ? (
        <p className={styles.line}>
          {row.kind === 'original' ? <TextQuote aria-hidden="true" /> : <Minus aria-hidden="true" />}
          <span className={hidden.hidden}>{t(row.kind === 'removed' ? 'changeRemoved' : 'changeBefore')}: </span>
          <span className={styles.lineText}>{before}</span>
        </p>
      ) : null}
      {after !== null ? (
        <p className={styles.line} data-status="success">
          <Plus aria-hidden="true" />
          <span className={hidden.hidden}>{t(before === null ? 'changeAdded' : 'changeAfter')}: </span>
          <span className={styles.lineText}>{after}</span>
        </p>
      ) : null}
    </>
  );
}

function Group({ group: { section, entry, kind, rows } }: { group: ChangeGroup }) {
  const t = useTranslations('workbench.ai');
  const fieldName = (field: string) => {
    const path = `fields.${field}` as never;
    return t.has(path) ? t(path) : field;
  };
  const isWhole = kind === 'added' || kind === 'removed';

  return (
    <li className={styles.group}>
      <p className={styles.heading}>
        {isWhole ? <strong>{t(kind === 'added' ? 'changeAdded' : 'changeRemoved')}: </strong> : null}
        {t(`sections.${section}` as never)}
        {entry ? ` · ${entry}` : null}
      </p>
      {rows.map((row, index) => (
        // The rows of one change have no identity of their own and never reorder.
        <div key={index} className={styles.row}>
          {rows[index - 1]?.field !== row.field ? <p className={styles.field}>{fieldName(row.field)}</p> : null}
          <RowText row={row} />
        </div>
      ))}
    </li>
  );
}

/** Every change of a proposal, in the words of the CV. A long list opens in two steps, never cut. */
export function ProposalChanges({ id, changes }: { id: string; changes: ChangeGroup[] }) {
  const t = useTranslations('workbench.ai');
  const listId = useId();
  const [showsAll, setShowsAll] = useState(false);
  const { shown, total } = firstChanges(changes, FIRST_ROWS);
  const isCut = !showsAll && shown.length < changes.length;

  return (
    <div id={id} className={styles.changes}>
      <ul id={listId} className={styles.list}>
        {(isCut ? shown : changes).map((group, index) => (
          <Group key={index} group={group} />
        ))}
      </ul>
      {shown.length < changes.length ? (
        <Button variant="text" size="s" aria-expanded={showsAll} aria-controls={listId} onPress={() => setShowsAll(!showsAll)}>
          {showsAll ? t('fewerChanges') : t('allChanges', { count: total })}
        </Button>
      ) : null}
    </div>
  );
}
