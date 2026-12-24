'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { Columns3, List, Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { IconButton } from '@/components/icon-button';
import { SegmentedButton } from '@/components/segmented-button';
import { TextField } from '@/components/text-field';
import { cx } from '@/lib/cx';

import styles from './tracker-toolbar.module.css';

export const TRACKER_VIEWS = ['kanban', 'table'] as const;
export type TrackerViewMode = (typeof TRACKER_VIEWS)[number];

export interface TrackerToolbarProps {
  query: string;
  onQueryChange: (query: string) => void;
  view: TrackerViewMode;
  onViewChange: (view: TrackerViewMode) => void;
  /** On phones the search is hidden until the header's search button opens it. */
  isSearchOpen: boolean;
}

export function TrackerToolbar({ query, onQueryChange, view, onViewChange, isSearchOpen }: TrackerToolbarProps) {
  const t = useTranslations('workspace.applications');
  const input = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  useFocusWhenOpened(input, isSearchOpen);

  return (
    <div className={cx(styles.tools, isSearchOpen && styles.open)}>
      <TextField
        inputRef={input}
        className={styles.search}
        variant="outlined"
        hideLabel
        label={t('search')}
        placeholder={t('searchPlaceholder')}
        value={query}
        onChange={onQueryChange}
        leadingIcon={<Search />}
        trailing={
          query ? (
            <IconButton
              size="s"
              aria-label={t('clearSearch')}
              onPress={() => {
                onQueryChange('');
                input.current?.focus();
              }}
            >
              <X />
            </IconButton>
          ) : undefined
        }
      />
      <SegmentedButton
        className={styles.views}
        aria-label={t('viewLabel')}
        items={[
          { id: 'kanban', label: t('tabKanban'), icon: <Columns3 /> },
          { id: 'table', label: t('tabTable'), icon: <List /> },
        ]}
        selectedKeys={[view]}
        onSelectionChange={([next]) => next && onViewChange(next)}
      />
    </div>
  );
}

function useFocusWhenOpened(input: RefObject<HTMLElement | null>, isOpen: boolean) {
  useEffect(() => {
    if (isOpen) input.current?.focus();
  }, [input, isOpen]);
}
