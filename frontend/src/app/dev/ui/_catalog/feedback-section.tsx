'use client';

import { useState } from 'react';

import { Button } from '@/components/button';
import { CircularProgress, LinearProgress, LoadingIndicator } from '@/components/progress';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import { Slider } from '@/components/slider';
import { snackbars } from '@/components/snackbar';

import { CatalogSection } from './catalog-section';
import styles from './catalog.module.css';

export function FeedbackSection() {
  const [value, setValue] = useState(60);
  const [undone, setUndone] = useState(0);

  const queueThree = () => {
    snackbars.add({ text: 'Đã lưu CV.', closeLabel: 'Đóng' });
    snackbars.add({
      text: 'Đã chuyển bản sơ yếu lý lịch tiếng Việt vào thùng rác, sẽ xoá hẳn sau ba mươi ngày.',
      actionLabel: 'Hoàn tác',
      onAction: () => setUndone((count) => count + 1),
      closeLabel: 'Đóng',
    });
    snackbars.add({ text: 'Đã sao chép liên kết.', closeLabel: 'Đóng' });
  };

  return (
    <CatalogSection id="feedback" title="Snackbar, progress, skeleton">
      <div className={styles.row} lang="vi">
        <Button variant="tonal" onPress={queueThree}>
          Xếp ba thông báo
        </Button>
        <span>Đã hoàn tác: {undone}</span>
      </div>

      <div className={styles.phone} lang="vi">
        <Slider label="Tiến độ" value={value} onChange={setValue} />
        <LinearProgress value={value} aria-label="Tiến độ tải lên" />
        <LinearProgress aria-label="Đang tải lên" />
        <div className={styles.row}>
          {(['s', 'm', 'l'] as const).map((size) => (
            <CircularProgress key={size} size={size} value={value} aria-label={`Tiến độ ${size}`} />
          ))}
          {(['s', 'm', 'l'] as const).map((size) => (
            <CircularProgress key={size} size={size} aria-label={`Đang xử lý ${size}`} />
          ))}
        </div>
        <div className={styles.row}>
          {(['s', 'm', 'l'] as const).map((size) => (
            <LoadingIndicator key={size} size={size} aria-label={`Đang tải ${size}`} />
          ))}
        </div>
        <DelayedSkeletonContainer immediate className={styles.stack} ariaLabel="Đang tải danh sách">
          <Skeleton width="60%" />
          <Skeleton />
          <Skeleton width="80%" height={48} />
        </DelayedSkeletonContainer>
      </div>
    </CatalogSection>
  );
}
