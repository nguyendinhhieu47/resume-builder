'use client';

import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';

import { DoodleBox, DoodleButton, Mascot, ringOutline, toneColor } from '@/components/mascot';
import { useAddress } from '@/lib/mascot/use-address';
import { useDismiss } from '@/lib/use-dismiss';
import { useIsCompactLayout } from '@/lib/use-media-query';

import { useTourTarget } from '../../hooks/use-tour-target';
import type { GuideEvent, TourStop } from '../../lib/guide-flow';
import { placeBubble, ringAround, type Size } from '../../lib/tour-geometry';
import { useGuideEscape } from './use-guide-escape';
import guideStyles from './guide.module.css';
import styles from './guide-tour.module.css';

export interface GuideTourProps {
  stops: readonly TourStop[];
  stop: TourStop;
  send: (event: GuideEvent) => void;
}

/** A ring around one place after another, and what it is for. */
export function GuideTour({ stops, stop, send }: GuideTourProps) {
  const t = useTranslations('workbench.guide.tour');
  const address = useAddress();
  const isCompact = useIsCompactLayout();
  const id = useId();
  const bubbleRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [size, setSize] = useState<Size | null>(null);

  const target = useTourTarget(stop, (seen) => send({ type: 'stopsSeen', stops: seen }));
  const isShown = target !== null;
  const close = () => send({ type: 'close' });
  useDismiss(bubbleRef, isShown, close);
  useGuideEscape(close);

  useEffect(() => {
    const bubble = bubbleRef.current;
    if (!isShown || !bubble) return;
    const observer = new ResizeObserver(() => setSize({ width: bubble.offsetWidth, height: bubble.offsetHeight }));
    observer.observe(bubble, { box: 'border-box' });
    return () => observer.disconnect();
  }, [isShown]);

  const focusTitle = useEffectEvent(() => titleRef.current?.focus({ preventScroll: true }));
  useEffect(() => {
    if (isShown) focusTitle();
  }, [isShown, stop]);

  if (!target) return null;

  const screen = { width: window.innerWidth, height: window.innerHeight };
  const ring = ringAround(target, screen);
  const place = size && placeBubble(ring, size, screen);
  const d = ringOutline(ring.width, ring.height);
  const step = stops.indexOf(stop) + 1;
  const isLast = step === stops.length;

  return createPortal(
    <>
      <svg className={styles.ring} style={ring} fill="none" strokeLinecap="round" aria-hidden="true">
        <path d={d} stroke={toneColor('paper')} strokeWidth="9" />
        <path d={d} stroke={toneColor('horn')} strokeWidth="4" />
      </svg>
      <div
        ref={bubbleRef}
        role="dialog"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        className={styles.bubble}
        style={place ?? undefined}
        data-placed={place ? '' : undefined}
      >
        {isCompact ? null : <Mascot key={stop} pose="wave" isTalking className={styles.mascot} />}
        <DoodleBox tone="paper" stroke={4} seed={6} className={styles.box}>
          <div className={guideStyles.scroll}>
            <h2 ref={titleRef} id={`${id}-title`} tabIndex={-1} className={`${guideStyles.title} ${styles.title}`}>
              {t(`${stop}.title`, address)}
            </h2>
            <p id={`${id}-text`}>{t(`${stop}.text`, address)}</p>
            <div className={styles.actions}>
              <span>{t('progress', { step, total: stops.length })}</span>
              <div className={guideStyles.buttons}>
                <DoodleButton tone="go" onClick={() => send({ type: 'next' })}>
                  {isLast ? t('done') : t('next')}
                </DoodleButton>
                {isLast ? null : <DoodleButton onClick={close}>{t('stop')}</DoodleButton>}
              </div>
            </div>
          </div>
        </DoodleBox>
      </div>
    </>,
    document.body,
  );
}
