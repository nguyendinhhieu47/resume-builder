'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { Mascot } from '@/components/mascot';
import { snackbars } from '@/components/snackbar';
import { mascotMemory } from '@/lib/mascot/use-mascot-memory';
import { useIsCompactLayout } from '@/lib/use-media-query';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import type { Guide } from '../../hooks/use-guide';
import { tipFor } from '../../lib/guide-tips';
import type { ToolMode } from '../builder-frame';
import { GuideGreeting } from './guide-greeting';
import { GuideSurface } from './guide-surface';
import { GuideTip } from './guide-tip';
import { GuideTour } from './guide-tour';
import styles from './guide.module.css';

export interface MascotGuideProps {
  guide: Guide;
  builder: UseCvBuilderReturn;
  mode: ToolMode;
}

const isTextField = (element: Element | null) =>
  element instanceof HTMLElement && (element.matches('input, textarea') || element.isContentEditable);

/** The mascot in the corner of the panel, and what it says there. On the tour it goes from place to place. */
export function MascotGuide({ guide, builder, mode }: MascotGuideProps) {
  const { state, send } = guide;
  const t = useTranslations('workbench.guide');
  const tToolbar = useTranslations('workbench.toolbar');
  const isCompact = useIsCompactLayout();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tip = tipFor(mode, builder.selection);

  const isOnTour = state.kind === 'tour';
  const wasOnTour = useRef(false);
  useEffect(() => {
    // Back in its corner; whoever ended the tour by going elsewhere stays there.
    if (wasOnTour.current && !isOnTour && document.activeElement === document.body) buttonRef.current?.focus();
    wasOnTour.current = isOnTour;
  }, [isOnTour]);

  const close = () => {
    const focused = document.activeElement;
    // Out of a field where somebody writes it takes nobody, and the greeting never had the focus.
    const comesBack = rootRef.current?.contains(focused) || (state.kind === 'tip' && !isTextField(focused));
    send({ type: 'close' });
    if (comesBack) buttonRef.current?.focus();
  };

  const hide = () => {
    send({ type: 'close' });
    mascotMemory.update({ isHidden: true });
    snackbars.add({ text: t('overview.hidden'), closeLabel: tToolbar('close') });
    // Where it can be called back from, once the bubble is gone.
    requestAnimationFrame(() => document.getElementById('toolbar-more-btn')?.focus());
  };

  const isGreeting = state.kind === 'greeting';
  const isTip = state.kind === 'tip' && tip !== null;
  const subject = isGreeting ? state.step : isTip ? tip : null;

  return (
    <div ref={rootRef} className={styles.guide}>
      {/* There before the greeting, or it would not be read out. */}
      <p role="status" className={styles.unseen}>
        {isGreeting ? t('greeting.hello') : null}
      </p>
      {state.kind === 'tour' ? (
        <GuideTour stops={state.stops} stop={state.stop} send={send} />
      ) : (
        <button
          ref={buttonRef}
          type="button"
          className={styles.character}
          aria-label={t('ask')}
          aria-haspopup="dialog"
          aria-expanded={subject !== null}
          onClick={() => (state.kind === 'idle' ? send({ type: 'toggle' }) : close())}
        >
          {/* A new key starts its lines moving again. */}
          <Mascot
            key={subject ?? 'quiet'}
            pose={subject && !isCompact ? 'point' : 'wave'}
            isTalking={subject !== null}
          />
        </button>
      )}
      {isGreeting ? (
        <GuideSurface label={t('ask')} isGreeting onClose={close}>
          <GuideGreeting
            step={state.step}
            onAnswer={(address) => {
              mascotMemory.update({ address });
              send({ type: 'addressed' });
            }}
            onStart={() => send({ type: 'startTour' })}
            onSkip={close}
          />
        </GuideSurface>
      ) : null}
      {isTip ? (
        <GuideSurface label={t('ask')} onClose={close}>
          <GuideTip
            tip={tip}
            industry={builder.cv.designConfig?.industry}
            onClose={close}
            onTour={() => send({ type: 'startTour' })}
            onHide={hide}
          />
        </GuideSurface>
      ) : null}
    </div>
  );
}
