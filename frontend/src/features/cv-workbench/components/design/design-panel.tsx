'use client';

import { useTranslations } from 'next-intl';
import { RotateCcw } from 'lucide-react';

import { Button } from '@/components/button';
import { snackbars } from '@/components/snackbar';
import type { DesignConfig } from '@/contracts/cv.contract';
import { pinDesign } from '@/lib/pdf-engine/design-values';
import { getTemplateSpec } from '@/lib/pdf-engine/template-specs';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { isDesignDefault, ownStepKey, patchDesign, resetDesign, restoreDesign } from './design-changes';
import { DesignDocument } from './design-document';
import type { DesignGroupProps } from './design-group';
import { DesignLayout } from './design-layout';
import styles from './design-panel.module.css';
import { DesignPhoto } from './design-photo';
import { DesignType } from './design-type';

interface DesignPanelProps {
  builder: UseCvBuilderReturn;
}

export function DesignPanel({ builder }: DesignPanelProps) {
  const t = useTranslations('workbench.design');
  const { cv, applyInlinePatch } = builder;

  /** One undo step, unless the key repeats within the history's short window. */
  const change = (key: string, next: (design: DesignConfig | undefined) => DesignConfig | undefined) =>
    applyInlinePatch(key, (prev) => {
      const designConfig = next(prev.designConfig);
      return designConfig === prev.designConfig ? prev : { ...prev, designConfig };
    });

  const spec = getTemplateSpec(cv.templateId);
  const group: DesignGroupProps = {
    design: cv.designConfig ?? {},
    spec,
    apply: (patch, dragKey) =>
      change(dragKey ? `design:${dragKey}` : ownStepKey(), (design) => patchDesign(design, patch, spec)),
  };

  const reset = () => {
    // What is on screen now, written out, so that Undo saves it as it looks.
    const before = pinDesign(cv.designConfig, spec);
    change(ownStepKey(), (design) => resetDesign(design, spec));
    snackbars.add({
      text: t('resetDone'),
      actionLabel: t('undo'),
      closeLabel: t('dismiss'),
      onAction: () => change(ownStepKey(), (design) => restoreDesign(design, before, spec)),
    });
  };

  return (
    <section className={styles.panel} aria-label={t('ariaLabel')}>
      <div className={styles.header}>
        <h2 className={styles.title}>{t('title')}</h2>
        <Button
          variant="text"
          icon={<RotateCcw />}
          isDisabled={isDesignDefault(cv.designConfig, spec)}
          onPress={reset}
        >
          {t('resetDefaults')}
        </Button>
      </div>
      <DesignDocument {...group} />
      <DesignType {...group} />
      <DesignLayout {...group} />
      <DesignPhoto {...group} />
    </section>
  );
}
