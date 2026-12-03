'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { type Article } from '../lib/blog-data';

export interface BlogArticlesGridProps {
  articles: Article[];
  onReadArticle: (id: string) => void;
}

export function BlogArticlesGrid({
  articles,
  onReadArticle,
}: BlogArticlesGridProps) {
  const t = useTranslations('editorial.blogPage.grid');

  const renderCardGraphic = (id: string) => {
    switch (id) {
      case '1':
        return (
          <svg viewBox="0 0 400 225" fill="none" xmlns="http://www.w3.org/2000/svg" className="blog-card__media-diagram">
            <rect width="400" height="225" fill="var(--bg-sunken)" />
            <path d="M0 45H400M0 90H400M0 135H400M0 180H400" stroke="var(--border-secondary)" strokeWidth="0.5" strokeDasharray="2 4" />
            <path d="M80 0V225M160 0V225M240 0V225M320 0V225" stroke="var(--border-secondary)" strokeWidth="0.5" strokeDasharray="2 4" />
            <rect x="40" y="55" width="140" height="70" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
            <text x="50" y="80" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="10" fontWeight="bold">USER-SPACE LOGS</text>
            <text x="50" y="105" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="9">O_DIRECT · io_uring</text>
            <line x1="180" y1="90" x2="230" y2="90" stroke="var(--text-primary)" strokeWidth="1.5" strokeDasharray="3 3" />
            <polygon points="230,86 238,90 230,94" fill="var(--text-primary)" />
            <rect x="240" y="55" width="120" height="70" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
            <text x="250" y="80" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="10" fontWeight="bold">CPU CORE 0</text>
            <text x="250" y="105" fill="var(--text-secondary)" fontFamily="var(--p-font-mono)" fontSize="9">Shared-Nothing</text>
            <rect x="40" y="150" width="320" height="30" fill="var(--bg-primary)" stroke="var(--border-primary)" strokeWidth="0.8" />
            <text x="50" y="170" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="9">RAM: 62MB · p99: 1.4ms · LOCK-FREE QUEUE</text>
          </svg>
        );
      case '2':
        return (
          <svg viewBox="0 0 400 225" fill="none" xmlns="http://www.w3.org/2000/svg" className="blog-card__media-diagram">
            <rect width="400" height="225" fill="var(--bg-sunken)" />
            <line x1="50" y1="20" x2="50" y2="205" stroke="var(--border-secondary)" strokeWidth="0.8" />
            <line x1="20" y1="180" x2="380" y2="180" stroke="var(--border-secondary)" strokeWidth="0.8" />
            <text x="360" y="195" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="9">+X</text>
            <text x="35" y="30" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="9">+Y</text>
            <rect x="70" y="45" width="260" height="24" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
            <text x="80" y="61" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="10">SECTION: WORK_EXPERIENCE (Score: +4)</text>
            <rect x="70" y="80" width="220" height="20" fill="var(--bg-primary)" stroke="var(--border-secondary)" strokeWidth="0.8" />
            <text x="80" y="94" fill="var(--text-secondary)" fontFamily="var(--p-font-mono)" fontSize="9">typicalCharWidth = 5.24pt · /ToUnicode</text>
            <rect x="70" y="110" width="260" height="40" fill="var(--bg-secondary)" stroke="var(--signal-accent)" strokeWidth="1" />
            <text x="80" y="126" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="9">XYZ FORMULA: ACTION + METRIC + OUTCOME</text>
            <text x="80" y="142" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9">Parseability Matrix: 100.0% Nominal Match</text>
          </svg>
        );
      case '3':
        return (
          <svg viewBox="0 0 400 225" fill="none" xmlns="http://www.w3.org/2000/svg" className="blog-card__media-diagram">
            <rect width="400" height="225" fill="var(--bg-sunken)" />
            <rect x="40" y="40" width="320" height="28" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
            <text x="50" y="58" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9">JD CLAUSE 01: "Kafka/Redpanda high-load"</text>
            <text x="310" y="58" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="10" fontWeight="bold">0.89</text>
            <rect x="40" y="78" width="320" height="28" fill="var(--bg-primary)" stroke="var(--signal-accent)" strokeWidth="1.5" />
            <text x="50" y="96" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="9">JD CLAUSE 02: "Kubernetes Operator C++"</text>
            <text x="310" y="96" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="10" fontWeight="bold">0.42 GAP</text>
            <rect x="40" y="116" width="320" height="28" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
            <text x="50" y="134" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9">JD CLAUSE 03: "PostgreSQL pgvector tuning"</text>
            <text x="310" y="134" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="10" fontWeight="bold">0.81</text>
            <text x="40" y="180" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="9">SCORE = 0.4·BM25 + 0.6·COSINE (bge-small-en-v1.5 INT8)</text>
          </svg>
        );
      case '4':
        return (
          <svg viewBox="0 0 400 225" fill="none" xmlns="http://www.w3.org/2000/svg" className="blog-card__media-diagram">
            <rect width="400" height="225" fill="var(--bg-sunken)" />
            <text x="40" y="45" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="10" fontWeight="bold">8GB BARE-METAL PHYSICAL RAM PARTITION</text>
            <rect x="40" y="65" width="320" height="35" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
            <rect x="40" y="65" width="60" height="35" fill="var(--text-primary)" />
            <rect x="100" y="65" width="45" height="35" fill="var(--border-hover)" />
            <rect x="145" y="65" width="55" height="35" fill="var(--border-primary)" />
            <rect x="200" y="65" width="40" height="35" fill="var(--text-tertiary)" />
            <text x="45" y="125" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9">■ OS: 480MB</text>
            <text x="135" y="125" fill="var(--text-secondary)" fontFamily="var(--p-font-mono)" fontSize="9">■ PGVECTOR: 120MB</text>
            <text x="250" y="125" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="9">■ REDPANDA: 62MB</text>
            <text x="45" y="145" fill="var(--text-secondary)" fontFamily="var(--p-font-mono)" fontSize="9">■ MEILISEARCH: 80MB</text>
            <text x="175" y="145" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="9">■ FREE BUFFER: 5.7 GB</text>
            <text x="45" y="180" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="9">SWAPFILE: 8GB NVMe BUFFER · CGROUP V2 ENFORCED</text>
          </svg>
        );
      case '5':
        return (
          <svg viewBox="0 0 400 225" fill="none" xmlns="http://www.w3.org/2000/svg" className="blog-card__media-diagram">
            <rect width="400" height="225" fill="var(--bg-sunken)" />
            <text x="40" y="45" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="10" fontWeight="bold">PDF ENGINE LATENCY (1,000 RUNS)</text>
            <text x="40" y="75" fill="var(--text-secondary)" fontFamily="var(--p-font-mono)" fontSize="9">PUPPETEER / CHROME (1,250 ms · 420 MB)</text>
            <rect x="40" y="85" width="310" height="20" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
            <rect x="40" y="85" width="280" height="20" fill="var(--text-tertiary)" />
            <text x="40" y="130" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9">TYPST CLI RUST (85 ms · 30 MB)</text>
            <rect x="40" y="140" width="310" height="20" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
            <rect x="40" y="140" width="22" height="20" fill="var(--signal-accent)" />
            <text x="70" y="154" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="10" fontWeight="bold">93.2% FASTER</text>
          </svg>
        );
      case '6':
        return (
          <svg viewBox="0 0 400 225" fill="none" xmlns="http://www.w3.org/2000/svg" className="blog-card__media-diagram">
            <rect width="400" height="225" fill="var(--bg-sunken)" />
            <circle cx="200" cy="112" r="60" stroke="var(--border-primary)" strokeWidth="1.5" strokeDasharray="4 6" fill="none" />
            <circle cx="200" cy="112" r="40" stroke="var(--border-secondary)" strokeWidth="0.8" fill="none" />
            <text x="200" y="42" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9" textAnchor="middle">HEAD (Atomic Producer)</text>
            <line x1="200" y1="46" x2="200" y2="52" stroke="var(--text-primary)" strokeWidth="1.5" />
            <text x="200" y="195" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="9" textAnchor="middle">TAIL (SSE Consumer)</text>
            <line x1="200" y1="182" x2="200" y2="172" stroke="var(--signal-accent)" strokeWidth="1.5" />
            <text x="200" y="112" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="10" fontWeight="bold" textAnchor="middle">LOCK-FREE</text>
            <text x="200" y="125" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="8" textAnchor="middle">64B CACHELINE PADDED</text>
          </svg>
        );
      default:
        return null;
    }
  };

  return (
    <section id="articles">
      <div className="blog-grid">
        {articles.map((article) => (
          <article
            key={article.id}
            className="blog-card prism-group"
            data-category={article.category}
            onClick={() => onReadArticle(article.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onReadArticle(article.id);
              }
            }}
          >
            <div className="blog-card__media prism-rim prism-rim--inset">
              {renderCardGraphic(article.id)}
            </div>

            <div className="blog-card__body">
              <h3 className="blog-card__title">{article.title}</h3>
              <p className="blog-card__excerpt">{article.excerpt}</p>
              <div className="blog-card__meta">
                <span className="blog-card__cat">{article.categoryLabel}</span>
                <span className="blog-card__meta-divider">·</span>
                <span>{article.date}</span>
                <span className="blog-card__meta-divider">·</span>
                <span>{article.readTime} {t('readTimeSuffix')}</span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
