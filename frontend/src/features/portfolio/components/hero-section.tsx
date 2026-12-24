import { ArrowRight, LayoutTemplate } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { LinkButton } from '@/components/link-button';

import styles from './hero-section.module.css';
import { TemplateSheets } from './template-sheets';

export function HeroSection() {
  const t = useTranslations('editorial.hero');

  return (
    <section className={styles.hero}>
      <div>
        <h1 className={styles.title}>
          {t('tagline')} <span className={styles.accent}>{t('taglineAccent')}</span>
        </h1>
        <p className={styles.text}>
          {t.rich('subtitle', { more: (chunks) => <span className={styles.more}>{chunks}</span> })}
        </p>
        <div className={styles.actions}>
          <LinkButton href="/dashboard?create=1" size="l" icon={<ArrowRight />}>
            {t('ctaPrimary')}
          </LinkButton>
          <LinkButton href="/templates" size="l" variant="tonal" icon={<LayoutTemplate />}>
            {t('ctaSecondary')}
          </LinkButton>
        </div>
      </div>
      <TemplateSheets />
    </section>
  );
}
