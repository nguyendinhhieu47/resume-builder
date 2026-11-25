'use client';

import React from 'react';
import { useTranslations } from 'next-intl';

export function BlogHero() {
  const t = useTranslations('editorial.blogPage.hero');

  return (
    <section className="blog-hero" id="blog-header">
      <div className="blog-hero__content">
        <h1 className="blog-hero__title">
          {t('title')} {t('titleAccent')}
        </h1>
        <p className="blog-hero__desc">{t('desc')}</p>
      </div>
    </section>
  );
}
