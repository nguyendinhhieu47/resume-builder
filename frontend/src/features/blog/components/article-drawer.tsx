'use client';

import React, { useEffect } from 'react';
import { type Article } from '../lib/blog-data';

export interface ArticleDrawerProps {
  isOpen: boolean;
  article: Article | null;
  onClose: () => void;
}

export function ArticleDrawer({
  isOpen,
  article,
  onClose,
}: ArticleDrawerProps) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!article) return null;

  return (
    <aside
      className={`blog-drawer ${isOpen ? 'is-open' : ''}`}
      id="article-drawer"
      aria-label="Article Reader"
      role="dialog"
      aria-modal="true"
    >
      <div className="blog-drawer__backdrop" id="drawer-backdrop" onClick={onClose} />
      <div className="blog-drawer__panel">
        {/* Top sticky bar of reader */}
        <div className="blog-drawer__topbar">
          <span style={{ color: 'var(--text-secondary)' }}>ENGINEERING DISPATCH READER</span>
          <button className="blog-drawer__close" id="drawer-close" aria-label="Close reader" onClick={onClose}>
            <span>Close</span>
            <span style={{ fontWeight: 'bold' }}>✕</span>
          </button>
        </div>

        {/* Drawer Content */}
        <div className="blog-drawer__content">
          <div className="blog-drawer__article-header">
            <div className="blog-card__meta" id="drawer-meta" style={{ marginBottom: 'var(--p-sp-8)' }}>
              {article.meta}
            </div>
            <h2 className="blog-drawer__article-title" id="drawer-title">
              {article.title}
            </h2>
          </div>

          <div
            className="blog-drawer__article-body"
            id="drawer-body"
            dangerouslySetInnerHTML={{ __html: article.content }}
          />
        </div>
      </div>
    </aside>
  );
};
