'use client';

import { useState } from 'react';

import { Shape, type ShapeName } from '@/components/shape';
import { cx } from '@/lib/cx';

import styles from './avatar.module.css';
import { initials } from './initials';

export type AvatarTone = 'primary' | 'secondary' | 'tertiary';

export interface AvatarProps {
  /** The person's name: the accessible name, and the source of the initials. */
  name: string;
  src?: string;
  shape?: ShapeName;
  size?: number;
  tone?: AvatarTone;
  className?: string;
}

export function Avatar({ name, src, shape = 'flower', size = 40, tone = 'primary', className }: AvatarProps) {
  // Which source failed, not whether one did, so a new `src` is tried again.
  const [failedSrc, setFailedSrc] = useState<string>();

  return (
    <span role="img" aria-label={name} className={cx(styles.avatar, className)}>
      <Shape name={shape} size={size} className={styles[tone]} style={{ fontSize: size * 0.35 }}>
        {src && src !== failedSrc ? (
          // eslint-disable-next-line @next/next/no-img-element -- avatar hosts are not known to next/image
          <img
            className={styles.image}
            src={src}
            alt=""
            onError={() => setFailedSrc(src)}
            // An image that failed before hydration fires no error event.
            ref={(image) => {
              if (image?.complete) image.decode().catch(() => setFailedSrc(src));
            }}
          />
        ) : (
          initials(name)
        )}
      </Shape>
    </span>
  );
}
