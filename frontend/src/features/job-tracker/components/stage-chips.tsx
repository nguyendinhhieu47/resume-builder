'use client';

import { ToggleButtonGroup } from 'react-aria-components/ToggleButtonGroup';

import { FilterChip } from '@/components/chip';
import type { JobStatus } from '@/contracts/job-tracker.contract';
import { jobStageStatus } from '@/lib/status-role';

import { useStageLabels } from '../hooks/use-stage-labels';
import { JOB_STAGES } from '../lib/board';
import styles from './stage-chips.module.css';

export interface StageChipsProps {
  'aria-label': string;
  value: JobStatus;
  onChange: (stage: JobStatus) => void;
}

/** Moves an application to a stage by keyboard or touch, as dragging its card does. */
export function StageChips({ 'aria-label': ariaLabel, value, onChange }: StageChipsProps) {
  const labels = useStageLabels();

  return (
    <ToggleButtonGroup
      aria-label={ariaLabel}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const chosen = JOB_STAGES.find((stage) => keys.has(stage));
        if (chosen) onChange(chosen);
      }}
      className={styles.chips}
      data-status={jobStageStatus(value)}
    >
      {JOB_STAGES.map((stage) => (
        <FilterChip key={stage} id={stage} className={styles.chip}>
          {labels[stage]}
        </FilterChip>
      ))}
    </ToggleButtonGroup>
  );
}
