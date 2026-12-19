import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Play } from 'lucide-react';
import { getTemplateById } from '@/features/cv-workbench/lib/templates';

interface HeroSectionProps {
  onNavigate?: (page: 'portfolio' | 'blog', hash?: string) => void;
}

/**
 * Hero cards show EzCV's own templates: names and preview images come from the template catalog
 * (the same renders the template gallery uses), so the hero never drifts from what users can pick.
 */
const SHOWCASE_TEMPLATES = (
  [
    { id: 'terminal-noir', variant: 'edge' },
    { id: 'harvard-ats-clean', variant: 'side' },
    { id: 'modern-split', variant: 'center' },
    { id: 'executive-serif', variant: 'side' },
    { id: 'corporate-clean', variant: 'edge' },
  ] as const
).map(({ id, variant }) => {
  const template = getTemplateById(id);
  return { id: template.id, name: template.name, image: template.imageUrl, variant };
});

export function HeroSection({}: HeroSectionProps) {
  const t = useTranslations('editorial.hero');

  return (
    <section className="hero" id="hero">
      <div className="hero__content">
        <h1 className="hero__tagline">
          {t('tagline')} <span>{t('taglineAccent')}</span>
        </h1>

        <p className="hero__subtitle">{t('subtitle')}</p>

        <div className="hero__actions">
          <Link href="/dashboard?create=1" className="btn btn--primary prism-rim prism-rim--pill">
            <span>{t('ctaPrimary')}</span>
          </Link>
          <Link href="/templates" className="btn btn--secondary prism-rim prism-rim--pill">
            <Play size={13} fill="currentColor" />
            <span>{t('ctaSecondary')}</span>
          </Link>
        </div>
      </div>

      <div className="hero__showcase-wrap">
        <div className="hero__showcase">
          {SHOWCASE_TEMPLATES.map((tpl) => {
            const cardClass = [
              'hero__cv-card',
              tpl.variant === 'center' ? 'hero__cv-card--center' : '',
              tpl.variant === 'edge' ? 'hero__cv-card--edge' : 'prism-rim prism-rim--inset',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <Link
                key={tpl.id}
                href="/templates"
                className={cardClass}
                aria-label={tpl.name}
                tabIndex={tpl.variant === 'edge' ? -1 : undefined}
              >
                <Image
                  src={tpl.image}
                  alt={tpl.name}
                  width={640}
                  height={906}
                  sizes="(max-width: 768px) 60vw, 420px"
                  className="hero__cv-img"
                  priority={tpl.variant === 'center'}
                  loading={tpl.variant === 'center' ? undefined : tpl.variant === 'edge' ? 'lazy' : 'eager'}
                />
                {tpl.variant !== 'edge' && (
                  <span className="hero__cv-label">{tpl.name}</span>
                )}
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
