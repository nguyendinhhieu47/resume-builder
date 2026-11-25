/**
 * @file portfolio-page.tsx
 * @description Minimalist monochrome home page featuring hero headline, pill CTAs, and CV showcase.
 */

'use client';

import React from 'react';
import { HeroSection } from './hero-section';

export interface PortfolioPageProps {
  onNavigate?: (page: 'portfolio' | 'blog', hash?: string) => void;
  onReadArticle?: (id: string) => void;
}

export function PortfolioPage({ onNavigate }: PortfolioPageProps) {
  return (
    <div className="portfolio-page">
      <HeroSection onNavigate={onNavigate} />
    </div>
  );
}
