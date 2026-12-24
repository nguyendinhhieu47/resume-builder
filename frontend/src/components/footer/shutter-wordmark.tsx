'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent,
} from 'react';

import { CAP, SHUTTER, approach, blades, clamp, f, glyphOf, layout, restPivot } from './shutter-glyphs';
import styles from './shutter-wordmark.module.css';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

function flip(event: MouseEvent<SVGGElement>) {
  const letter = event.currentTarget;
  letter.classList.remove(styles.flipping);
  void letter.getBoundingClientRect(); // restarts the animation
  letter.classList.add(styles.flipping);
}

export interface ShutterWordmarkProps {
  word: string;
  /** The place of the letter drawn as the shutter. */
  shutterAt: number;
}

/**
 * The brand across the full width. The shutter's pivot follows the pointer anywhere in the
 * surrounding footer and turns when pressed; the other letters part under the pointer and flip.
 */
export function ShutterWordmark({ word, shutterAt }: ShutterWordmarkProps) {
  const { items, width } = useMemo(() => layout(word.toUpperCase(), shutterAt), [word, shutterAt]);
  const shutterX = items.find((item) => item.shutter)?.x;

  const clipId = `wordmark-${useId().replace(/[^\w-]/g, '')}`;
  const svgRef = useRef<SVGSVGElement>(null);
  const bladeRefs = useRef<(SVGPolygonElement | null)[]>([]);
  const pointer = useRef({ x: 0, y: 0, isInside: false });
  const pivot = useRef(restPivot(0));

  const [turns, setTurns] = useState(0);
  const [wasSeen, setSeen] = useState(false);
  const [isVisible, setVisible] = useState(false);
  const isStill = useReducedMotion();

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (entry.isIntersecting) setSeen(true);
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    const area = svg?.closest('footer');
    if (!svg || !area || shutterX === undefined) return;
    const onMove = (event: PointerEvent) => {
      const box = svg.getBoundingClientRect();
      const scale = box.width / width || 1;
      pointer.current = {
        x: (event.clientX - box.left) / scale - shutterX,
        y: (event.clientY - box.top) / scale,
        isInside: true,
      };
    };
    const onLeave = () => {
      pointer.current.isInside = false;
    };
    area.addEventListener('pointermove', onMove);
    area.addEventListener('pointerleave', onLeave);
    return () => {
      area.removeEventListener('pointermove', onMove);
      area.removeEventListener('pointerleave', onLeave);
    };
  }, [shutterX, width]);

  useEffect(() => {
    const paint = ([x, y]: [number, number]) => {
      blades(x, y, turns).forEach((points, i) => {
        bladeRefs.current[i]?.setAttribute('points', points.map(f).join(' '));
      });
    };
    const rest = restPivot(turns);
    if (isStill || !isVisible) {
      pivot.current = rest;
      paint(rest);
      return;
    }
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { x, y, isInside } = pointer.current;
      const [toX, toY] = isInside ? [clamp(x, 8, 92), clamp(y, 8, 92)] : rest;
      const [fromX, fromY] = pivot.current;
      pivot.current = [approach(fromX, toX, 0.12, seconds), approach(fromY, toY, 0.12, seconds)];
      paint(pivot.current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isStill, isVisible, turns]);

  return (
    <svg
      ref={svgRef}
      className={styles.wordmark}
      viewBox={`0 0 ${f(width)} ${CAP}`}
      data-seen={wasSeen || undefined}
      role="img"
      aria-label={word}
    >
      <defs>
        <clipPath id={`${clipId}-top`}>
          <rect x={-40} y={-200} width={400} height={252.6} />
        </clipPath>
        <clipPath id={`${clipId}-bottom`}>
          <rect x={-40} y={51.4} width={400} height={250} />
        </clipPath>
      </defs>
      {items.map(({ ch, x, shutter }, i) => {
        const glyph = glyphOf(ch);
        const paths = glyph.d.map((d) => <path key={d} d={d} fillRule="evenodd" />);
        return (
          <g key={i} transform={`translate(${f(x)} 0)`}>
            <g className={styles.rise} style={{ '--rise-delay': `${i * 90}ms` } as CSSProperties}>
              {shutter ? (
                <g className={styles.letter} onClick={() => setTurns((count) => count + 1)}>
                  <rect width={SHUTTER} height={CAP} fill="transparent" />
                  {blades(...restPivot(turns), turns).map((points, blade) => (
                    <polygon
                      key={blade}
                      ref={(element) => {
                        bladeRefs.current[blade] = element;
                      }}
                      points={points.map(f).join(' ')}
                    />
                  ))}
                </g>
              ) : (
                <g
                  className={styles.letter}
                  onClick={isStill ? undefined : flip}
                  onAnimationEnd={(event) => event.currentTarget.classList.remove(styles.flipping)}
                >
                  <rect width={glyph.w} height={CAP} fill="transparent" />
                  <g clipPath={`url(#${clipId}-top)`}>
                    <g className={styles.top}>{paths}</g>
                  </g>
                  <g clipPath={`url(#${clipId}-bottom)`}>
                    <g className={styles.bottom}>{paths}</g>
                  </g>
                </g>
              )}
            </g>
          </g>
        );
      })}
    </svg>
  );
}
