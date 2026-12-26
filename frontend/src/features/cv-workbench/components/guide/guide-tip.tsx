'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { DoodleBox, DoodleButton } from '@/components/mascot';
import type { IndustryPresetId } from '@/contracts/cv.contract';
import type { AppLocale } from '@/i18n/locales';
import { asksAddress } from '@/lib/mascot/address';
import { useAddress } from '@/lib/mascot/use-address';
import { mascotMemory } from '@/lib/mascot/use-mascot-memory';
import { getIndustryCopy } from '@/lib/resume-presets';

import { hasThirdRule, industryForTip, type ModeTip, type SectionTip, type TipId } from '../../lib/guide-tips';
import { GuideAddress } from './guide-address';
import styles from './guide.module.css';

export interface GuideTipProps {
  tip: TipId;
  industry: IndustryPresetId | undefined;
  onClose: () => void;
  onTour: () => void;
  onHide: () => void;
}

/** What to do or to write where somebody is. */
export function GuideTip({ tip, industry, onClose, onTour, onHide }: GuideTipProps) {
  const t = useTranslations('workbench.guide');
  const close = <DoodleButton onClick={onClose}>{t('close')}</DoodleButton>;

  switch (tip) {
    case 'overview':
      return <OverviewTip close={close} onTour={onTour} onHide={onHide} />;
    case 'templates':
    case 'design':
    case 'check':
      return <ModeTipText id={tip} close={close} />;
    default:
      return <SectionTipText id={tip} industry={industry} close={close} />;
  }
}

function SectionTipText({
  id,
  industry,
  close,
}: {
  id: SectionTip;
  industry: IndustryPresetId | undefined;
  close: ReactNode;
}) {
  const t = useTranslations('workbench.guide');
  const locale = useLocale();
  const address = useAddress();
  const ofIndustry = id === 'basics' ? industryForTip(industry) : null;

  return (
    <>
      <h2 className={styles.title}>{t(`tips.${id}.joke`, address)}</h2>
      <ul className={styles.rules}>
        <li>{t(`tips.${id}.rule1`, address)}</li>
        <li>{t(`tips.${id}.rule2`, address)}</li>
        {hasThirdRule(id) ? <li>{t(`tips.${id}.rule3`, address)}</li> : null}
        {ofIndustry ? <li>{getIndustryCopy(ofIndustry, locale).atsTipBody}</li> : null}
      </ul>
      <DoodleBox tone="dont" stroke={2.6} seed={11} className={styles.example}>
        <p className={styles.label}>
          <Mark d="M3 3.4 15.4 15M14.6 2.8 3.2 15.4" tone="cross" />
          {t('dontLabel')}
        </p>
        <p>{t(`tips.${id}.dont`)}</p>
      </DoodleBox>
      <DoodleBox tone="do" stroke={2.6} seed={12} className={styles.example}>
        <p className={styles.label}>
          <Mark d="M2.6 9.6 7.2 15 15.6 2.8" tone="tick" />
          {t('doLabel')}
        </p>
        <p>{t(`tips.${id}.do`)}</p>
      </DoodleBox>
      <div className={styles.buttons}>{close}</div>
    </>
  );
}

function Mark({ d, tone }: { d: string; tone: 'cross' | 'tick' }) {
  return (
    <svg viewBox="0 0 18 18" className={styles[tone]} aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ModeTipText({ id, close }: { id: ModeTip; close: ReactNode }) {
  const t = useTranslations('workbench.guide.tips');
  return (
    <>
      <h2 className={styles.title}>{t(`${id}.joke`)}</h2>
      <p>{t(`${id}.text`)}</p>
      <div className={styles.buttons}>{close}</div>
    </>
  );
}

/** At the list of sections: the way back into the tour, and what else the site has. */
function OverviewTip({ close, onTour, onHide }: { close: ReactNode; onTour: () => void; onHide: () => void }) {
  const t = useTranslations('workbench.guide.overview');
  const locale = useLocale() as AppLocale;
  const address = useAddress();
  const [isAsking, setAsking] = useState(false);
  const wasAsking = useRef(false);
  const answerRef = useRef<HTMLButtonElement>(null);
  const changeRef = useRef<HTMLButtonElement>(null);

  // The button that was pressed is gone.
  useEffect(() => {
    if (isAsking) answerRef.current?.focus();
    else if (wasAsking.current) changeRef.current?.focus();
    wasAsking.current = isAsking;
  }, [isAsking]);

  if (isAsking) {
    return (
      <GuideAddress
        firstRef={answerRef}
        onAnswer={(answer) => {
          mascotMemory.update({ address: answer });
          setAsking(false);
        }}
      />
    );
  }

  return (
    <>
      <h2 className={styles.title}>{t('title', address)}</h2>
      <p>{t('text')}</p>
      <h3 className={styles.subtitle}>{t('more')}</h3>
      <ul className={styles.rules}>
        <li>{t('ai')}</li>
        <li>{t('design')}</li>
        <li>
          <Link href="/dashboard?tab=cover_letter">{t('letters')}</Link>
        </li>
        <li>
          <Link href="/applications">{t('tracker')}</Link>
        </li>
        <li>
          <Link href="/dashboard">{t('documents')}</Link>
        </li>
      </ul>
      <div className={styles.buttons}>
        <DoodleButton tone="go" onClick={onTour}>
          {t('again')}
        </DoodleButton>
        {asksAddress(locale) ? (
          <DoodleButton ref={changeRef} onClick={() => setAsking(true)}>
            {t('address')}
          </DoodleButton>
        ) : null}
        <DoodleButton onClick={onHide}>{t('hide')}</DoodleButton>
        {close}
      </div>
    </>
  );
}
