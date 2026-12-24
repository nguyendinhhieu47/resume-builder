'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components/Tabs';

import type { JobStatus } from '@/contracts/job-tracker.contract';
import { jobStageStatus } from '@/lib/status-role';

import { useStageLabels } from '../hooks/use-stage-labels';
import { isJobStage, type StageGroup } from '../lib/board';
import styles from './stage-tabs.module.css';

export interface StageTabsProps {
  'aria-label': string;
  groups: StageGroup[];
  value: JobStatus;
  onChange: (stage: JobStatus) => void;
  /** Hides the counts, which are not known yet. */
  isLoading: boolean;
  /** The chosen stage. */
  children: ReactNode;
}

/** The phone's board: one stage at a time. */
export function StageTabs({ 'aria-label': ariaLabel, groups, value, onChange, isLoading, children }: StageTabsProps) {
  const labels = useStageLabels();
  const list = useRef<HTMLDivElement>(null);

  // The chosen tab may be cut off by the edge of the screen, or chosen from elsewhere.
  useEffect(() => {
    list.current?.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [value]);

  return (
    <Tabs
      selectedKey={value}
      onSelectionChange={(key) => {
        if (typeof key === 'string' && isJobStage(key)) onChange(key);
      }}
      className={styles.tabs}
    >
      <TabList ref={list} aria-label={ariaLabel} className={styles.list}>
        {groups.map(({ stage, items }) => (
          <Tab key={stage} id={stage} data-status={jobStageStatus(stage)} className={styles.tab}>
            <span className={styles.count}>{isLoading ? '–' : items.length}</span>{' '}
            <span>{labels[stage]}</span>
          </Tab>
        ))}
      </TabList>
      <TabPanel id={value} className={styles.panel}>
        {children}
      </TabPanel>
    </Tabs>
  );
}
