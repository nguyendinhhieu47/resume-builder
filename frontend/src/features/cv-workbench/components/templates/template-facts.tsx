'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Check, Info } from 'lucide-react';

import { Badge } from '@/components/badge';
import { TEMPLATE_SPECS } from '@/lib/pdf-engine/template-specs';

import { useTemplateText } from '../../hooks/use-template-text';
import { templateFeatures } from '../../lib/template-facts';
import type { CvTemplate } from '../../lib/templates';
import styles from './template-details.module.css';

/** The whole first page, and how an ATS reads it. */
export function TemplatePreview({ template, name }: { template: CvTemplate; name: string }) {
  const t = useTranslations('editorial.templates');

  return (
    <>
      <div className={styles.preview}>
        <Image
          key={template.id}
          src={template.imageUrl}
          alt={t('previewAlt', { name })}
          width={640}
          height={906}
          sizes="240px"
          loading="eager"
          className={styles.sheet}
        />
      </div>
      <Badge status={template.atsSafe ? 'success' : 'neutral'} className={styles.ats}>
        {template.atsSafe ? <Check aria-hidden="true" /> : <Info aria-hidden="true" />}
        {template.atsSafe ? t('atsReadable') : t('atsLimited')}
      </Badge>
    </>
  );
}

export function TemplateFeatures({ template }: { template: CvTemplate }) {
  const t = useTranslations('editorial.templates');
  const own = useTemplateText()(template).features;
  const features = own ?? templateFeatures(TEMPLATE_SPECS[template.id]).map((key) => t(`features.${key}`));

  return (
    <div>
      <h3 className={styles.label}>{t('featuresLabel')}</h3>
      <ul className={styles.features}>
        {features.map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
    </div>
  );
}
