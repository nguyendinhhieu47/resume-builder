import { FileWarning, RotateCw } from 'lucide-react';

import { NativeButton } from '../native-button';
import styles from './preview-failure.module.css';

interface PreviewFailureProps {
  message: string;
  retryLabel: string;
  /** A new number announces the message again. */
  alertId: number;
  isRetrying: boolean;
  onRetry: () => void;
}

export function PreviewFailure({ message, retryLabel, alertId, isRetrying, onRetry }: PreviewFailureProps) {
  return (
    <div className={styles.failure}>
      <FileWarning className={styles.icon} aria-hidden="true" />
      <p key={alertId} role="alert" className={styles.message}>
        {message}
      </p>
      <NativeButton size="s" icon={<RotateCw />} isLoading={isRetrying} onClick={onRetry}>
        {retryLabel}
      </NativeButton>
    </div>
  );
}
