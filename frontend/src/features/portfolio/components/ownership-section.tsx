import React from 'react';
import { useTranslations } from 'next-intl';
import { CrosshairCard } from '@/components';

export function OwnershipSection() {
  const t = useTranslations('editorial.ownership');

  return (
    <section className="section section-container" id="ownership">
      <div className="ownership-hero">
        <span className="features-intro__label">{t('sectionBadge')}</span>
        <h2 className="ownership-hero__heading">
          {t('heading')} <span className="serif-italic">{t('headingAccent')}</span>
        </h2>
        <p className="ownership-hero__desc">
          {t('desc')}
        </p>
      </div>

      {/* Value prop grid */}
      <div className="grid-3">
        <CrosshairCard
          title={t('card1Title')}
          subtitle={t('card1Sub')}
          headerAction={<span className="badge badge--neutral">{t('card1Badge')}</span>}
        >
          <div className="value-card" style={{ padding: 0, border: 'none', background: 'transparent' }}>
            <span className="value-card__index">A</span>
            <h3 className="value-card__title">{t('card1Heading')}</h3>
            <p className="value-card__desc">
              {t('card1Desc')}
            </p>
            <a
              href="https://github.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--ghost"
              style={{ marginTop: 'var(--p-sp-16)' }}
            >
              <span className="btn__icon">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0 1 12 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z"/>
                </svg>
              </span>
              {t('card1Action')}
            </a>
          </div>
        </CrosshairCard>

        <CrosshairCard
          title={t('card2Title')}
          subtitle={t('card2Sub')}
          headerAction={<span className="badge badge--emerald">{t('card2Badge')}</span>}
        >
          <div className="value-card" style={{ padding: 0, border: 'none', background: 'transparent' }}>
            <span className="value-card__index">B</span>
            <h3 className="value-card__title">{t('card2Heading')}</h3>
            <p className="value-card__desc">
              {t('card2Desc')}
            </p>
          </div>
        </CrosshairCard>

        <CrosshairCard
          title={t('card3Title')}
          subtitle={t('card3Sub')}
          headerAction={<span className="badge badge--amber">{t('card3Badge')}</span>}
        >
          <div className="value-card" style={{ padding: 0, border: 'none', background: 'transparent' }}>
            <span className="value-card__index">C</span>
            <h3 className="value-card__title">{t('card3Heading')}</h3>
            <p className="value-card__desc">
              {t('card3Desc')}
            </p>
          </div>
        </CrosshairCard>
      </div>
    </section>
  );
}
