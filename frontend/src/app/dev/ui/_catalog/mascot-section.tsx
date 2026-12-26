'use client';

import { useState } from 'react';

import { DoodleBox, DoodleButton, Mascot, type Pose, type Tone } from '@/components/mascot';

import { CatalogSection } from './catalog-section';
import styles from './catalog.module.css';

const POSES: Pose[] = ['wave', 'point', 'sad'];
const TONES: Tone[] = ['paper', 'board', 'soft', 'dont', 'do'];

export function MascotSection() {
  const [round, setRound] = useState(0);

  return (
    <CatalogSection id="mascot" title="Mascot and its boxes">
      <div className={styles.row}>
        {POSES.map((pose) => (
          <Mascot key={pose} pose={pose} className={styles.mascot} />
        ))}
        {POSES.map((pose) => (
          <Mascot key={`${pose}-${round}`} pose={pose} isTalking className={styles.mascot} />
        ))}
      </div>
      <div className={styles.row} lang="vi">
        <DoodleButton tone="go" onClick={() => setRound((count) => count + 1)}>
          Nói lại đi
        </DoodleButton>
        <DoodleButton>Tiểu đệ lui đi</DoodleButton>
      </div>
      <div className={styles.row}>
        <DoodleBox tone="paper" stroke={4} seed={5} tail="left" className={styles.doodle} lang="vi">
          Đại ca khoe công trạng đi! Nhớ kèm con số, giang hồ giờ không tin lời nói suông.
        </DoodleBox>
        <DoodleBox tone="paper" stroke={4} seed={6} tail="bottom" className={styles.doodle} lang="ja">
          親分、ここが縄張りです。項目を押すと書けます。順番はドラッグで変えられます。
        </DoodleBox>
        {TONES.map((tone, index) => (
          <DoodleBox key={tone} tone={tone} stroke={2.6} seed={10 + index} className={styles.doodle}>
            {tone}
          </DoodleBox>
        ))}
      </div>
    </CatalogSection>
  );
}
