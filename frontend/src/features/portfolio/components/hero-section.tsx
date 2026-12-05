import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Play } from 'lucide-react';

interface HeroSectionProps {
  onNavigate?: (page: 'portfolio' | 'blog', hash?: string) => void;
}

const SHOWCASE_TEMPLATES = [
  {
    id: 'lapras',
    name: 'Lapras',
    image: '/templates/jpg/lapras.jpg',
    variant: 'edge' as const,
  },
  {
    id: 'onyx',
    name: 'Onyx ATS Standard',
    image: '/templates/jpg/onyx.jpg',
    variant: 'side' as const,
  },
  {
    id: 'bronzor',
    name: 'Bronzor Modern',
    image: '/templates/jpg/bronzor.jpg',
    variant: 'center' as const,
  },
  {
    id: 'chikorita',
    name: 'Chikorita Clean',
    image: '/templates/jpg/chikorita.jpg',
    variant: 'side' as const,
  },
  {
    id: 'azurill',
    name: 'Azurill',
    image: '/templates/jpg/azurill.jpg',
    variant: 'edge' as const,
  },
];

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
                  width={420}
                  height={540}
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
