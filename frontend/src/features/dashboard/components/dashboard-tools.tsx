'use client';

import { FileText, LayoutGrid, List, Mail, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { SegmentedButton } from '@/components/segmented-button';
import { TextField } from '@/components/text-field';

import type { DashboardLayout } from '../hooks/use-dashboard-layout';
import type { countDocuments, DocumentFilter } from '../lib/document-filter';
import styles from './dashboard-tools.module.css';

interface DashboardToolsProps {
  search: string;
  onSearchChange: (search: string) => void;
  filter: DocumentFilter;
  onFilterChange: (filter: DocumentFilter) => void;
  /** Without them, while loading, the filter shows no numbers. */
  counts?: ReturnType<typeof countDocuments>;
  layout: DashboardLayout;
  onLayoutChange: (layout: DashboardLayout) => void;
}

/** Search, the type filter (not in the trash), and grid or list. */
export function DashboardTools({
  search,
  onSearchChange,
  filter,
  onFilterChange,
  counts,
  layout,
  onLayoutChange,
}: DashboardToolsProps) {
  const t = useTranslations('workspace.dashboard');

  return (
    <div className={styles.tools}>
      <TextField
        type="search"
        variant="outlined"
        name="workspace-document-search"
        autoComplete="off"
        spellCheck="false"
        label={t('searchPlaceholder')}
        placeholder={t('searchPlaceholder')}
        hideLabel
        leadingIcon={<Search />}
        value={search}
        onChange={onSearchChange}
        className={styles.search}
      />
      {filter === 'trash' ? null : (
        <div className={styles.filter}>
          <SegmentedButton<DocumentFilter>
            aria-label={t('filterLabel')}
            className={styles.filterGroup}
            items={[
              { id: 'all', label: t('tabAll'), count: counts?.all },
              { id: 'resume', label: t('tabResumes'), icon: <FileText />, count: counts?.resume },
              { id: 'cover_letter', label: t('tabCoverLetters'), icon: <Mail />, count: counts?.cover_letter },
            ]}
            selectedKeys={[filter]}
            onSelectionChange={([next]) => onFilterChange(next)}
          />
        </div>
      )}
      <div className={styles.view}>
        <SegmentedButton<DashboardLayout>
          aria-label={t('viewLabel')}
          className={styles.viewGroup}
          items={[
            { id: 'grid', label: t('gridView'), icon: <LayoutGrid />, isIconOnly: true },
            { id: 'list', label: t('listView'), icon: <List />, isIconOnly: true },
          ]}
          selectedKeys={[layout]}
          onSelectionChange={([next]) => onLayoutChange(next)}
        />
      </div>
    </div>
  );
}
