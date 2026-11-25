/**
 * @file section-sidebar.tsx
 * @description Navigation sidebar for jumping between CV sections in the editor.
 */

'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import {
  User,
  Briefcase,
  GraduationCap,
  Sparkles,
  FolderGit2,
  Award,
  Crosshair,
} from 'lucide-react';
import type { BuilderSectionTab, UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor.module.css';

interface SectionSidebarProps {
  builder: UseCvBuilderReturn;
}

export function SectionSidebar({ builder }: SectionSidebarProps) {
  const { cv, activeTab, setActiveTab } = builder;
  const t = useTranslations('workbench.sections');
  const tCheck = useTranslations('workbench.check');

  const sections: Array<{
    id: BuilderSectionTab;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    { id: 'basics', label: t('basics'), icon: <User size={15} /> },
    {
      id: 'experience',
      label: t('experience'),
      icon: <Briefcase size={15} />,
      count: cv.content.experience.length,
    },
    {
      id: 'education',
      label: t('education'),
      icon: <GraduationCap size={15} />,
      count: cv.content.education.length,
    },
    {
      id: 'skills',
      label: t('skills'),
      icon: <Sparkles size={15} />,
      count: cv.content.skills.length,
    },
    {
      id: 'projects',
      label: t('projects'),
      icon: <FolderGit2 size={15} />,
      count: cv.content.projects.length,
    },
    {
      id: 'certifications',
      label: t('certifications'),
      icon: <Award size={15} />,
      count: cv.content.certifications?.length ?? 0,
    },
    {
      id: 'jd-matcher',
      label: tCheck('tabJd'),
      icon: <Crosshair size={15} />,
    },
  ];

  return (
    <nav className={styles.navSidebar} aria-label="Resume Sections Navigation">
      <div
        style={{
          fontFamily: 'var(--p-font-mono)',
          fontSize: '10px',
          fontWeight: 700,
          color: 'var(--text-tertiary)',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          padding: '4px 12px 8px 12px',
        }}
      >
        {t('addSection')}
      </div>

      {sections.map((sec) => {
        const isActive = activeTab === sec.id;
        return (
          <button
            key={sec.id}
            type="button"
            className={`${styles.navItem} ${isActive ? styles.navItemActive : ''}`}
            onClick={() => setActiveTab(sec.id)}
          >
            <div className={styles.navItemLeft}>
              <span className={styles.navIcon}>{sec.icon}</span>
              <span>{sec.label}</span>
            </div>
            {sec.count !== undefined ? (
              <span className={styles.navBadge}>{sec.count}</span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}
