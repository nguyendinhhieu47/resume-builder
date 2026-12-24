import { Check } from 'lucide-react';

import styles from './switch.module.css';

/** The drawing of a switch: the track and its thumb. */
export function SwitchTrack() {
  return (
    <span className={styles.track} aria-hidden="true">
      <span className={styles.thumb}>
        <Check />
      </span>
    </span>
  );
}

/** The drawing alone, for a control that announces its own state, such as a menu item. */
export function SwitchIndicator({ isSelected }: { isSelected: boolean }) {
  return (
    <span className={styles.switch} aria-hidden="true">
      <span className={styles.indicator} data-selected={isSelected || undefined}>
        <SwitchTrack />
      </span>
    </span>
  );
}
