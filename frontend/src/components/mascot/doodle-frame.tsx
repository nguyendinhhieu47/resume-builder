'use client';

import { useEffect, useRef, useState } from 'react';

import { boxOutline, type BoxOutlineOptions } from './doodle-shapes';
import type { Tone } from './sketch';
import { toneColor } from './tone';
import styles from './doodle.module.css';

export interface DoodleFrameProps extends BoxOutlineOptions {
  tone: Tone;
}

/** The hand-drawn edge and colour of the element it is in, which has the class `framed`. */
export function DoodleFrame({ tone, stroke, seed, tail }: DoodleFrameProps) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const box = ref.current?.parentElement;
    // Without it the plain border stays.
    if (!box || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const [width, height] = [box.offsetWidth, box.offsetHeight];
      setSize((last) => (last.width === width && last.height === height ? last : { width, height }));
    });
    observer.observe(box, { box: 'border-box' });
    return () => observer.disconnect();
  }, []);

  const d = boxOutline(size.width, size.height, { seed, stroke, tail });
  const beside = Math.min(5, stroke + 0.8);

  return (
    <svg ref={ref} className={styles.frame} data-drawn={d ? '' : undefined} aria-hidden="true">
      {d ? (
        <>
          {tone === 'paper' && tail ? <path d={d} transform="translate(6 6)" fill={toneColor('petal')} /> : null}
          <path d={d} fill={toneColor(tone === 'go' ? 'go' : 'paper')} />
          {tone === 'paper' ? null : (
            <path d={d} transform={`translate(${beside} ${beside})`} fill={toneColor(tone)} />
          )}
          <path
            d={d}
            fill="none"
            stroke={toneColor('ink')}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : null}
    </svg>
  );
}
