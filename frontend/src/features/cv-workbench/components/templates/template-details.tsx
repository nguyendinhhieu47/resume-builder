'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowRight, X } from 'lucide-react';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { LinkButton } from '@/components/link-button';
import { SegmentedButton } from '@/components/segmented-button';
import { Select } from '@/components/select';
import { Sheet } from '@/components/sheet';
import type { IndustryPresetId } from '@/contracts/cv.contract';
import { LOCALE_META, SUPPORTED_LOCALES, normalizeLocale, type DocumentLanguage } from '@/i18n/locales';
import { getIndustryCopy, INDUSTRY_PRESET_IDS } from '@/lib/resume-presets';
import { useMediaQuery } from '@/lib/use-media-query';
import type { NewResumeStartMode } from '@/lib/workspace/create-resume';

import { useCreateFromTemplate } from '../../hooks/use-create-from-template';
import { usePanelFit } from '../../hooks/use-panel-fit';
import { useTemplateText } from '../../hooks/use-template-text';
import { returnToCard } from '../../lib/return-to-card';
import type { CvTemplate } from '../../lib/templates';
import styles from './template-details.module.css';
import { TemplateFeatures, TemplatePreview } from './template-facts';

/** From here the details stand beside the grid; below it they slide over the page. */
const PANEL_QUERY = '(min-width: 1200px)';

export interface TemplateDetailsProps {
  template: CvTemplate;
  isOpen: boolean;
  onClose: () => void;
  /** The card that opened it. */
  openerRef: RefObject<HTMLElement | null>;
}

/**
 * The details of a template and the choices for a résumé with it. It stays mounted while closed,
 * so the choices are kept from one template to the next.
 */
export function TemplateDetails({ template, isOpen, onClose, openerRef }: TemplateDetailsProps) {
  const t = useTranslations('editorial.templates');
  const locale = useLocale();
  const isPanel = useMediaQuery(PANEL_QUERY);
  const { name, bestFor } = useTemplateText()(template);
  const { create, isCreating, failure } = useCreateFromTemplate(isOpen ? template.id : null);
  const [mode, setMode] = useState<NewResumeStartMode>('blank');
  const [industry, setIndustry] = useState<IndustryPresetId>('general');
  const [docLang, setDocLang] = useState<DocumentLanguage>('auto');

  const choicesRef = useRef<HTMLDivElement>(null);
  const industryRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);

  // What has just appeared may be outside the part that is scrolled into view.
  useEffect(() => {
    if (mode === 'sample') industryRef.current?.scrollIntoView({ block: 'nearest' });
  }, [mode]);
  useEffect(() => {
    if (failure) footerRef.current?.scrollIntoView({ block: 'nearest' });
  }, [failure]);

  const content = (
    <div className={styles.content}>
      <TemplatePreview template={template} name={name} />

      <div ref={choicesRef} className={styles.choices}>
        <div className={styles.choice}>
          <h3 className={styles.label}>{t('startLabel')}</h3>
          <SegmentedButton<NewResumeStartMode>
            aria-label={t('startLabel')}
            className={styles.segments}
            items={[
              { id: 'blank', label: t('startBlank') },
              { id: 'sample', label: t('startSample') },
            ]}
            selectedKeys={[mode]}
            onSelectionChange={([next]) => setMode(next)}
          />
          <p className={styles.hint}>{mode === 'blank' ? t('startBlankHint') : t('startSampleHint')}</p>
        </div>
        {mode === 'sample' ? (
          <div ref={industryRef} className={styles.industry}>
            <Select<IndustryPresetId>
              label={t('industryLabel')}
              placeholder={t('selectPlaceholder')}
              items={INDUSTRY_PRESET_IDS.map((id) => ({ id, label: getIndustryCopy(id, locale).label }))}
              selectedKey={industry}
              onSelectionChange={setIndustry}
            />
          </div>
        ) : null}
        <Select<DocumentLanguage>
          label={t('languageLabel')}
          placeholder={t('selectPlaceholder')}
          items={[
            { id: 'auto', label: t('languageAuto', { language: LOCALE_META[normalizeLocale(locale)].nativeLabel }) },
            ...SUPPORTED_LOCALES.map((code) => ({ id: code, label: LOCALE_META[code].nativeLabel })),
          ]}
          selectedKey={docLang}
          onSelectionChange={setDocLang}
        />
      </div>

      <TemplateFeatures template={template} />
    </div>
  );

  const footer = (
    <div ref={footerRef} className={styles.footer}>
      {/* Always there, so that a screen reader hears what appears in it. */}
      <div role="alert" className={styles.failure}>
        {failure ? <p>{failure === 'guest-full' ? t('guestFull') : t('createFailed')}</p> : null}
        {failure === 'guest-full' ? (
          <LinkButton href="/register" variant="text">
            {t('createAccount')}
          </LinkButton>
        ) : null}
      </div>
      <Button
        size="l"
        icon={<ArrowRight />}
        isLoading={isCreating}
        onPress={() => void create({ mode, industry, docLang, templateId: template.id })}
      >
        {t('create')}
      </Button>
    </div>
  );

  const subtitle = `${template.columns === 1 ? t('oneCol') : t('twoCol')} · ${t('bestFor', { roles: bestFor })}`;

  if (isPanel) {
    return isOpen ? (
      <DetailsPanel
        key={template.id}
        title={name}
        subtitle={subtitle}
        onClose={onClose}
        openerRef={openerRef}
        choicesRef={choicesRef}
        footerRef={footerRef}
      >
        {content}
        {footer}
      </DetailsPanel>
    ) : null;
  }
  return (
    <Sheet title={name} isOpen={isOpen} onOpenChange={(open) => (open ? undefined : onClose())} closeLabel={t('close')}>
      <p className={styles.subtitle}>{subtitle}</p>
      {content}
      {footer}
    </Sheet>
  );
}

interface DetailsPanelProps extends Pick<TemplateDetailsProps, 'onClose' | 'openerRef'> {
  title: string;
  subtitle: string;
  choicesRef: RefObject<HTMLElement | null>;
  footerRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}

/** The panel is after the whole grid in the page, so it takes the focus and gives it back. */
function DetailsPanel({
  title,
  subtitle,
  onClose,
  openerRef,
  choicesRef,
  footerRef,
  children,
}: DetailsPanelProps) {
  const t = useTranslations('editorial.templates');
  const panelRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  usePanelFit({ panelRef, choicesRef, footerRef, openerRef });

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  const close = () => returnToCard(onClose, openerRef.current);
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault(); // Taken: nothing else closes on it.
    close();
  };

  return (
    <aside
      ref={panelRef}
      aria-labelledby="template-details-title"
      className={styles.panel}
      onKeyDown={closeOnEscape}
    >
      <header className={styles.header}>
        <div className={styles.heading}>
          <h2 ref={titleRef} id="template-details-title" tabIndex={-1} className={styles.title}>
            {title}
          </h2>
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
        <IconButton aria-label={t('close')} onPress={close}>
          <X />
        </IconButton>
      </header>
      {children}
    </aside>
  );
}
