'use client';

import React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { CrosshairCard } from '@/components';
import { getRfcList } from '../lib/blog-data';

export function RFCsTable() {
  const locale = useLocale();
  const t = useTranslations('editorial.blogPage.rfcs');
  const rfcList = getRfcList(locale);

  return (
    <section className="section section--crosshaired" id="rfcs">
      <div className="section-bar">
        <div className="section-bar__left">
          <span className="section-bar__number">{t('sectionNumber')}</span>
          <span className="section-bar__divider">/</span>
          <span>{t('sectionBarLeft')}</span>
        </div>
        <div className="section-bar__right">
          <span>{t('sectionBarRight')}</span>
        </div>
      </div>

      <div className="container" style={{ paddingTop: 'var(--p-sp-32)', paddingBottom: 'var(--p-sp-48)' }}>
        <CrosshairCard
          title={t('cardTitle')}
          subtitle={t('cardSubtitle')}
          headerAction={<span className="badge badge--neutral">{t('artifactsBadge', { count: rfcList.length })}</span>}
        >
          <div style={{ overflowX: 'auto' }}>
            <table className="rfc-table">
              <thead>
                <tr>
                  <th>{t('thId')}</th>
                  <th>{t('thTitle')}</th>
                  <th>{t('thDomain')}</th>
                  <th>{t('thFormat')}</th>
                  <th>{t('thSize')}</th>
                  <th>{t('thAction')}</th>
                </tr>
              </thead>
              <tbody>
                {rfcList.map((rfc) => (
                  <tr key={rfc.id}>
                    <td className="rfc-table__id">{rfc.id}</td>
                    <td>
                      <div className="rfc-table__title">{rfc.title}</div>
                      <div style={{ color: 'var(--text-tertiary)', fontSize: '11px' }}>{rfc.desc}</div>
                    </td>
                    <td>
                      <span className="rfc-table__badge">{rfc.domain}</span>
                    </td>
                    <td>{rfc.format}</td>
                    <td>{rfc.size}</td>
                    <td>
                      <a
                        href={rfc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rfc-table__btn"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                          <polyline points="7 10 12 15 17 10"></polyline>
                          <line x1="12" y1="15" x2="12" y2="3"></line>
                        </svg>
                        {t('download')}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CrosshairCard>
      </div>
    </section>
  );
}
