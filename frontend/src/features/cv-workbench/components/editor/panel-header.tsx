'use client';

import type { ReactNode, Ref } from 'react';
import { ArrowLeft } from 'lucide-react';

import { IconButton } from '@/components/icon-button';

import styles from './panel-header.module.css';

interface PanelHeaderProps {
  title: string;
  /** Focus goes here when the view opens from the panel itself. */
  titleRef: Ref<HTMLHeadingElement>;
  backLabel: string;
  onBack: () => void;
  trailing?: ReactNode;
}

/** The top of a section's view. It stays in sight while the entries scroll. */
export function PanelHeader({ title, titleRef, backLabel, onBack, trailing }: PanelHeaderProps) {
  return (
    <div className={styles.header}>
      <IconButton aria-label={backLabel} onPress={onBack}>
        <ArrowLeft />
      </IconButton>
      <h2 ref={titleRef} tabIndex={-1} className={styles.title}>
        {title}
      </h2>
      {trailing}
    </div>
  );
}
