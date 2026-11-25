/**
 * @file editor-panel.tsx
 * @description Unified single-column CV editor merging Document Sections outline and details
 * into a cohesive, collapsible Accordion layout with sticky quick-jump navigation.
 * Full 11-section support matching Reactive Resume Unified Schema.
 */

'use client';

import React, { useState, useRef } from 'react';
import { useTranslations } from 'next-intl';
import {
  User,
  Link2,
  Briefcase,
  GraduationCap,
  Zap,
  FolderGit2,
  Trophy,
  Award,
  Bookmark,
  HeartHandshake,
  PhoneCall,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Plus,
} from 'lucide-react';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { BasicsForm } from './basics-form';
import { ProfilesForm } from './profiles-form';
import { ExperienceForm } from './experience-form';
import { EducationForm } from './education-form';
import { SkillsForm } from './skills-form';
import { ProjectsForm } from './projects-form';
import { AwardsForm } from './awards-form';
import { CertificationsForm } from './certifications-form';
import { InterestsForm } from './interests-form';
import { VolunteerForm } from './volunteer-form';
import { ReferencesForm } from './references-form';
import styles from './editor.module.css';

interface EditorPanelProps {
  builder: UseCvBuilderReturn;
}

type SectionKey =
  | 'basics'
  | 'profiles'
  | 'experience'
  | 'education'
  | 'skills'
  | 'projects'
  | 'awards'
  | 'certifications'
  | 'interests'
  | 'volunteer'
  | 'references';

export function EditorPanel({ builder }: EditorPanelProps) {
  const {
    cv,
    addProfile,
    addExperience,
    addEducation,
    addSkill,
    addProject,
    addAward,
    addCertification,
    addInterest,
    addVolunteer,
    addReference,
  } = builder;

  const t = useTranslations('workbench.sections');

  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const pillsListRef = useRef<HTMLDivElement>(null);

  // Track expanded state for each section
  const [expandedSections, setExpandedSections] = useState<Record<SectionKey, boolean>>({
    basics: true,
    profiles: false,
    experience: true,
    education: true,
    skills: true,
    projects: true,
    awards: false,
    certifications: false,
    interests: false,
    volunteer: false,
    references: false,
  });

  const [activePill, setActivePill] = useState<SectionKey>('basics');

  const toggleSection = (key: SectionKey) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const areAllExpanded = Object.values(expandedSections).every(Boolean);

  const toggleAll = () => {
    const nextState = !areAllExpanded;
    setExpandedSections({
      basics: nextState,
      profiles: nextState,
      experience: nextState,
      education: nextState,
      skills: nextState,
      projects: nextState,
      awards: nextState,
      certifications: nextState,
      interests: nextState,
      volunteer: nextState,
      references: nextState,
    });
  };

  const handlePillsWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY !== 0 && pillsListRef.current) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  };

  const scrollToSection = (key: SectionKey) => {
    setActivePill(key);
    // Ensure section is expanded
    setExpandedSections((prev) => ({ ...prev, [key]: true }));

    // Scroll pill into view horizontally
    const pillBtn = document.getElementById(`pill-${key}`);
    if (pillBtn) {
      pillBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }

    // Scroll to section in main scroll area
    const el = document.getElementById(`section-${key}`);
    if (el && scrollAreaRef.current) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const sectionsConfig: Array<{
    key: SectionKey;
    label: string;
    icon: React.ReactNode;
    count?: number;
    description: string;
    onAdd?: () => void;
    addLabel?: string;
    component: React.ReactNode;
  }> = [
    {
      key: 'basics',
      label: t('basics'),
      icon: <User size={15} />,
      description: t('basicsDesc'),
      component: <BasicsForm builder={builder} embedded />,
    },
    {
      key: 'profiles',
      label: t('profiles'),
      icon: <Link2 size={15} />,
      count: (cv.content.profiles || []).length,
      description: t('profilesDesc'),
      onAdd: addProfile,
      addLabel: t('addProfile'),
      component: <ProfilesForm builder={builder} embedded />,
    },
    {
      key: 'experience',
      label: t('experience'),
      icon: <Briefcase size={15} />,
      count: cv.content.experience.length,
      description: t('experienceDesc'),
      onAdd: addExperience,
      addLabel: t('addRole'),
      component: <ExperienceForm builder={builder} embedded />,
    },
    {
      key: 'education',
      label: t('education'),
      icon: <GraduationCap size={15} />,
      count: cv.content.education.length,
      description: t('educationDesc'),
      onAdd: addEducation,
      addLabel: t('addDegree'),
      component: <EducationForm builder={builder} embedded />,
    },
    {
      key: 'skills',
      label: t('skills'),
      icon: <Zap size={15} />,
      count: cv.content.skills.length,
      description: t('skillsDesc'),
      onAdd: addSkill,
      addLabel: t('addGroup'),
      component: <SkillsForm builder={builder} embedded />,
    },
    {
      key: 'projects',
      label: t('projects'),
      icon: <FolderGit2 size={15} />,
      count: cv.content.projects.length,
      description: t('projectsDesc'),
      onAdd: addProject,
      addLabel: t('addProject'),
      component: <ProjectsForm builder={builder} embedded />,
    },
    {
      key: 'awards',
      label: t('awards'),
      icon: <Trophy size={15} />,
      count: (cv.content.awards || []).length,
      description: t('awardsDesc'),
      onAdd: addAward,
      addLabel: t('addAward'),
      component: <AwardsForm builder={builder} embedded />,
    },
    {
      key: 'certifications',
      label: t('certifications'),
      icon: <Award size={15} />,
      count: (cv.content.certifications || []).length,
      description: t('certificationsDesc'),
      onAdd: addCertification,
      addLabel: t('addCertification'),
      component: <CertificationsForm builder={builder} embedded />,
    },
    {
      key: 'interests',
      label: t('interests'),
      icon: <Bookmark size={15} />,
      count: (cv.content.interests || []).length,
      description: t('interestsDesc'),
      onAdd: addInterest,
      addLabel: t('addInterest'),
      component: <InterestsForm builder={builder} embedded />,
    },
    {
      key: 'volunteer',
      label: t('volunteer'),
      icon: <HeartHandshake size={15} />,
      count: (cv.content.volunteer || []).length,
      description: t('volunteerDesc'),
      onAdd: addVolunteer,
      addLabel: t('addVolunteer'),
      component: <VolunteerForm builder={builder} embedded />,
    },
    {
      key: 'references',
      label: t('references'),
      icon: <PhoneCall size={15} />,
      count: (cv.content.references || []).length,
      description: t('referencesDesc'),
      onAdd: addReference,
      addLabel: t('addReference'),
      component: <ReferencesForm builder={builder} embedded />,
    },
  ];

  return (
    <div className={styles.unifiedContainer}>
      {/* Sticky Top Section Navigation & Jump Bar */}
      <div className={styles.stickyHeader}>
        <div className={styles.navPillsRow}>
          <div
            ref={pillsListRef}
            className={styles.pillsScrollList}
            onWheel={handlePillsWheel}
          >
            {sectionsConfig.map((sec) => (
              <button
                key={sec.key}
                id={`pill-${sec.key}`}
                type="button"
                className={`${styles.navPill} ${activePill === sec.key ? styles.navPillActive : ''}`}
                onClick={() => scrollToSection(sec.key)}
                title={`Jump to ${sec.label}`}
              >
                {sec.icon}
                <span>{sec.label}</span>
                {typeof sec.count === 'number' && (
                  <span className={styles.sectionCardBadge}>{sec.count}</span>
                )}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={styles.toggleAllBtn}
            onClick={toggleAll}
            title={areAllExpanded ? t('collapseAll') : t('expandAll')}
          >
            <ChevronsUpDown size={12} />
            <span>{areAllExpanded ? t('collapseAll') : t('expandAll')}</span>
          </button>
        </div>
      </div>

      {/* Accordion Sections Scroll Body */}
      <div ref={scrollAreaRef} className={styles.sectionsScrollArea}>
        {sectionsConfig.map((sec) => {
          const isExpanded = Boolean(expandedSections[sec.key]);

          return (
            <div
              key={sec.key}
              id={`section-${sec.key}`}
              className={`${styles.accordionSection} ${isExpanded ? styles.accordionSectionExpanded : ''}`}
            >
              {/* Accordion Header */}
              <div
                className={styles.accordionHeader}
                onClick={() => toggleSection(sec.key)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleSection(sec.key);
                  }
                }}
              >
                <div className={styles.accordionTitleGroup}>
                  <span className={styles.sectionIcon}>{sec.icon}</span>
                  <div>
                    <div className={styles.accordionTitleRow}>
                      <span className={styles.accordionTitle}>{sec.label}</span>
                      {typeof sec.count === 'number' && (
                        <span className={styles.sectionCardBadge}>{sec.count}</span>
                      )}
                    </div>
                    <span className={styles.accordionDesc}>{sec.description}</span>
                  </div>
                </div>

                <div className={styles.accordionActions} onClick={(e) => e.stopPropagation()}>
                  {sec.onAdd && sec.addLabel && (
                    <button
                      type="button"
                      className="btn btn--secondary"
                      style={{ fontSize: '11px', padding: '3px 10px', height: '26px' }}
                      onClick={sec.onAdd}
                    >
                      <Plus size={12} />
                      <span>{sec.addLabel}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.accordionChevronBtn}
                    onClick={() => toggleSection(sec.key)}
                    title={isExpanded ? 'Collapse Section' : 'Expand Section'}
                  >
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                </div>
              </div>

              {/* Accordion Body Content */}
              {isExpanded && (
                <div className={styles.accordionContent}>
                  {sec.component}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
