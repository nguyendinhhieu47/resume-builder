'use client';

import type { ReactNode } from 'react';
import { CloudOff, FileText, Mail, Plus, RefreshCw, SearchX, Trash2, Upload, X, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Shape } from '@/components/shape';

import styles from './dashboard-empty.module.css';

export type DashboardEmptyKind = 'resumes' | 'letters' | 'trash' | 'noMatch' | 'loadError';

interface DashboardEmptyProps {
  kind: DashboardEmptyKind;
  isCreatingLetter: boolean;
  onCreateResume: () => void;
  onImport: () => void;
  onCreateLetter: () => void;
  onClearSearch: () => void;
  onRetry: () => void;
}

/** Why no document is shown, and what to do about it. */
export function DashboardEmpty({ kind, isCreatingLetter, ...on }: DashboardEmptyProps) {
  const t = useTranslations('workspace.dashboard');
  const tGeneral = useTranslations('common.general');

  const content: Record<
    DashboardEmptyKind,
    { icon: LucideIcon; title: string; hint: string; actions?: ReactNode }
  > = {
    resumes: {
      icon: FileText,
      title: t('emptyWorkspaceTitle'),
      hint: t('emptyHint'),
      actions: (
        <>
          <Button icon={<Plus />} onPress={on.onCreateResume}>
            {t('newResume')}
          </Button>
          <Button variant="tonal" icon={<Upload />} onPress={on.onImport}>
            {t('importResume')}
          </Button>
        </>
      ),
    },
    letters: {
      icon: Mail,
      title: t('noLetters'),
      hint: t('emptyHint'),
      actions: (
        <Button icon={<Plus />} isLoading={isCreatingLetter} onPress={on.onCreateLetter}>
          {t('newCoverLetter')}
        </Button>
      ),
    },
    trash: { icon: Trash2, title: t('trashEmpty'), hint: t('trashHint') },
    noMatch: {
      icon: SearchX,
      title: t('noDocsFound'),
      hint: t('noDocsFoundHint'),
      actions: (
        <Button variant="tonal" icon={<X />} onPress={on.onClearSearch}>
          {t('clearSearch')}
        </Button>
      ),
    },
    loadError: {
      icon: CloudOff,
      title: t('loadError'),
      hint: t('loadErrorHint'),
      actions: (
        <Button variant="tonal" icon={<RefreshCw />} onPress={on.onRetry}>
          {tGeneral('retry')}
        </Button>
      ),
    },
  };
  const { icon: Icon, title, hint, actions } = content[kind];

  return (
    <div className={styles.empty}>
      <Shape name="cookie" size={96} className={styles.shape}>
        <Icon className={styles.icon} aria-hidden="true" />
      </Shape>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.hint}>{hint}</p>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </div>
  );
}
