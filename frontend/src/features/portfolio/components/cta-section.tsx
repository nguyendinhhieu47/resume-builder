import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';

export function CTASection() {
  const t = useTranslations('editorial.ctaSection');

  return (
    <section className="cta-section" id="workbench">
      <div className="cta-banner">
        <span className="cta-section__label">{t('label')}</span>

        <h2 className="cta-section__heading">
          {t('title')} <span className="serif-italic">{t('titleAccent')}</span>
        </h2>

        <p className="cta-section__desc">{t('desc')}</p>

        <div className="cta-section__actions">
          <Link href="/dashboard?create=1" className="btn btn--primary">
            <span>{t('ctaPrimary')}</span>
            <ArrowRight size={16} />
          </Link>
          <a
            href="https://github.com/nguyendinhhieu47/resume-builder"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--secondary"
          >
            {t('ctaSecondary')}
          </a>
        </div>
      </div>
    </section>
  );
}
