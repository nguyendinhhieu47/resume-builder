import { memo } from 'react';

import { cx } from '@/lib/cx';

import { POSE_VIEW_BOX, sketchPose, type Frame, type Pose, type Stroke } from './sketch';
import { toneColor } from './tone';
import styles from './mascot.module.css';

/** How far the white edge of a sticker reaches out, both sides together. */
const EDGE = 7;
const FRAMES: Record<'still' | 'talking', Frame[]> = { still: [0], talking: [0, 1, 2] };

const drawn = new Map<string, Stroke[]>();
function strokesOf(pose: Pose, frame: Frame): Stroke[] {
  const key = `${pose}-${frame}`;
  const strokes = drawn.get(key) ?? sketchPose(pose, frame);
  drawn.set(key, strokes);
  return strokes;
}

export interface MascotProps {
  pose: Pose;
  /** Its lines move for about four seconds. A new `key` starts them again. */
  isTalking?: boolean;
  className?: string;
}

/** The mascot. A decoration: whatever it stands for has its own name. */
export const Mascot = memo(function Mascot({ pose, isTalking = false, className }: MascotProps) {
  return (
    <svg
      viewBox={POSE_VIEW_BOX[pose]}
      className={cx(styles.mascot, isTalking && styles.talking, className)}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {FRAMES[isTalking ? 'talking' : 'still'].map((frame) => {
        const strokes = strokesOf(pose, frame);
        return (
          <g key={frame} className={styles.frame} fill="none">
            {/* The edge of a sticker, without which it is lost on a dark page. */}
            <g stroke={toneColor('paper')}>
              {strokes.map(({ d, width }, index) => (width ? <path key={index} d={d} strokeWidth={width + EDGE} /> : null))}
            </g>
            {strokes.map(({ d, fill, stroke, width }, index) => (
              <path
                key={index}
                d={d}
                fill={fill && toneColor(fill)}
                stroke={stroke && toneColor(stroke)}
                strokeWidth={width}
              />
            ))}
          </g>
        );
      })}
    </svg>
  );
});
