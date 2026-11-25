/**
 * @file editor-panel.tsx
 * @description Multi-industry CV editor with Industry Preset switcher, 12-section Accordion,
 * section reordering (Up/Down), and inline custom section heading overrides.
 */

'use client';

import React, { useState, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  User,
  Link2,
  Briefcase,
  GraduationCap,
  Zap,
  FolderKanban,
  Languages,
  Trophy,
  Award,
  Bookmark,
  HeartHandshake,
  PhoneCall,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  ArrowUp,
  ArrowDown,
  Pencil,
  Check,
  Plus,
} from 'lucide-react';
import type { IndustryPresetId, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import {
  INDUSTRY_PRESETS,
  getIndustryCopy,
  resolveEffectiveSectionOrder,
  resolveSectionHeading,
} from '@/lib/resume-presets';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { BasicsForm } from './basics-form';
import { ProfilesForm } from './profiles-form';
import { ExperienceForm } from './experience-form';
import { EducationForm } from './education-form';
import { SkillsForm } from './skills-form';
import { ProjectsForm } from './projects-form';
import { LanguagesForm } from './languages-form';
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
  | 'languages'
  | 'awards'
  | 'certifications'
  | 'interests'
  | 'volunteer'
  | 'references';

const PRESET_IDS: IndustryPresetId[] = ['general', 'business', 'creative', 'tech', 'academic'];

export function EditorPanel({ builder }: EditorPanelProps) {
  const {
    cv,
    setIndustryPreset,
    moveSectionOrder,
    updateCustomSectionTitle,
    addProfile,
    addExperience,
    addEducation,
    addSkill,
    addProject,
    addLanguage,
    addAward,
    addCertification,
    addInterest,
    addVolunteer,
    addReference,
  } = builder;

  const locale = useLocale();
  const t = useTranslations('workbench.sections');

  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const pillsListRef = useRef<HTMLDivElement>(null);

  const [expandedSections, setExpandedSections] = useState<Record<SectionKey, boolean>>({
    basics: true,
    profiles: true,
    experience: true,
    education: true,
    skills: true,
    projects: true,
    languages: false,
    awards: false,
    certifications: false,
    interests: false,
    volunteer: false,
    references: false,
  });

  const [activePill, setActivePill] = useState<SectionKey>('basics');
  const [editingTitleKey, setEditingTitleKey] = useState<ResumeSectionOrderKey | null>(null);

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
      languages: nextState,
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
    setExpandedSections((prev) => ({ ...prev, [key]: true }));

    const pillBtn = document.getElementById(`pill-${key}`);
    if (pillBtn) {
      pillBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }

    const el = document.getElementById(`section-${key}`);
    if (el && scrollAreaRef.current) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const activeIndustry: IndustryPresetId = cv.designConfig?.industry || 'general';
  const effectiveBodyOrder = resolveEffectiveSectionOrder(cv.designConfig).filter(
    (k): k is Exclude<ResumeSectionOrderKey, 'summary'> => k !== 'summary'
  );

  type SectionMeta = {
    key: SectionKey;
    orderKey?: ResumeSectionOrderKey;
    label: string;
    icon: React.ReactNode;
    count?: number;
    description: string;
    onAdd?: () => void;
    addLabel?: string;
    component: React.ReactNode;
  };

  const bodySectionMap: Record<Exclude<ResumeSectionOrderKey, 'summary'>, SectionMeta> = {
    experience: {
      key: 'experience',
      orderKey: 'experience',
      label: resolveSectionHeading('experience', cv.designConfig, t('experience'), locale),
      icon: <Briefcase size={15} />,
      count: cv.content.experience.length,
      description: t('experienceDesc'),
      onAdd: addExperience,
      addLabel: t('addRole'),
      component: <ExperienceForm builder={builder} embedded />,
    },
    projects: {
      key: 'projects',
      orderKey: 'projects',
      label: resolveSectionHeading('projects', cv.designConfig, t('projects'), locale),
      icon: <FolderKanban size={15} />,
      count: cv.content.projects.length,
      description: t('projectsDesc'),
      onAdd: addProject,
      addLabel: t('addProject'),
      component: <ProjectsForm builder={builder} embedded />,
    },
    education: {
      key: 'education',
      orderKey: 'education',
      label: resolveSectionHeading('education', cv.designConfig, t('education'), locale),
      icon: <GraduationCap size={15} />,
      count: cv.content.education.length,
      description: t('educationDesc'),
      onAdd: addEducation,
      addLabel: t('addDegree'),
      component: <EducationForm builder={builder} embedded />,
    },
    skills: {
      key: 'skills',
      orderKey: 'skills',
      label: resolveSectionHeading('skills', cv.designConfig, t('skills'), locale),
      icon: <Zap size={15} />,
      count: cv.content.skills.length,
      description: t('skillsDesc'),
      onAdd: addSkill,
      addLabel: t('addGroup'),
      component: <SkillsForm builder={builder} embedded />,
    },
    languages: {
      key: 'languages',
      orderKey: 'languages',
      label: resolveSectionHeading('languages', cv.designConfig, t('languages'), locale),
      icon: <Languages size={15} />,
      count: (cv.content.languages || []).length,
      description: t('languagesDesc'),
      onAdd: addLanguage,
      addLabel: t('addLanguage'),
      component: <LanguagesForm builder={builder} embedded />,
    },
    certifications: {
      key: 'certifications',
      orderKey: 'certifications',
      label: resolveSectionHeading('certifications', cv.designConfig, t('certifications'), locale),
      icon: <Award size={15} />,
      count: (cv.content.certifications || []).length,
      description: t('certificationsDesc'),
      onAdd: addCertification,
      addLabel: t('addCertification'),
      component: <CertificationsForm builder={builder} embedded />,
    },
    awards: {
      key: 'awards',
      orderKey: 'awards',
      label: resolveSectionHeading('awards', cv.designConfig, t('awards'), locale),
      icon: <Trophy size={15} />,
      count: (cv.content.awards || []).length,
      description: t('awardsDesc'),
      onAdd: addAward,
      addLabel: t('addAward'),
      component: <AwardsForm builder={builder} embedded />,
    },
    volunteer: {
      key: 'volunteer',
      orderKey: 'volunteer',
      label: resolveSectionHeading('volunteer', cv.designConfig, t('volunteer'), locale),
      icon: <HeartHandshake size={15} />,
      count: (cv.content.volunteer || []).length,
      description: t('volunteerDesc'),
      onAdd: addVolunteer,
      addLabel: t('addVolunteer'),
      component: <VolunteerForm builder={builder} embedded />,
    },
    interests: {
      key: 'interests',
      orderKey: 'interests',
      label: resolveSectionHeading('interests', cv.designConfig, t('interests'), locale),
      icon: <Bookmark size={15} />,
      count: (cv.content.interests || []).length,
      description: t('interestsDesc'),
      onAdd: addInterest,
      addLabel: t('addInterest'),
      component: <InterestsForm builder={builder} embedded />,
    },
    references: {
      key: 'references',
      orderKey: 'references',
      label: resolveSectionHeading('references', cv.designConfig, t('references'), locale),
      icon: <PhoneCall size={15} />,
      count: (cv.content.references || []).length,
      description: t('referencesDesc'),
      onAdd: addReference,
      addLabel: t('addReference'),
      component: <ReferencesForm builder={builder} embedded />,
    },
  };

  const sectionsConfig: SectionMeta[] = [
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
      onAdd: () => addProfile(),
      addLabel: t('addProfile'),
      component: <ProfilesForm builder={builder} embedded />,
    },
    ...effectiveBodyOrder.map((k) => bodySectionMap[k]),
  ];

  return (
    <div className={styles.unifiedContainer}>
      {/* Sticky Top Industry Preset + Section Navigation Bar */}
      <div className={styles.stickyHeader}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            flexWrap: 'wrap',
            paddingBottom: '8px',
            marginBottom: '8px',
            borderBottom: '1px solid var(--border-secondary)',
          }}
        >
          <span
            style={{
              fontFamily: 'var(--p-font-mono)',
              fontSize: '10px',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              color: 'var(--text-tertiary)',
              marginRight: '4px',
            }}
          >
            {t('industryLabel')}:
          </span>
          {PRESET_IDS.map((pid) => {
            const copy = getIndustryCopy(pid, locale);
            const isSelected = activeIndustry === pid;
            return (
              <button
                key={pid}
                type="button"
                className={`${styles.navPill} ${isSelected ? styles.navPillActive : ''}`}
                style={{ fontSize: '11px', padding: '3px 10px', height: '25px' }}
                onClick={() => setIndustryPreset(pid)}
                title={INDUSTRY_PRESETS[pid] ? copy.description : ''}
              >
                {copy.shortLabel}
              </button>
            );
          })}
        </div>

        <div className={styles.navPillsRow}>
          <div ref={pillsListRef} className={styles.pillsScrollList} onWheel={handlePillsWheel}>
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
          const isEditingHeading = sec.orderKey && editingTitleKey === sec.orderKey;

          return (
            <div
              key={sec.key}
              id={`section-${sec.key}`}
              className={`${styles.accordionSection} ${isExpanded ? styles.accordionSectionExpanded : ''}`}
            >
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
                    <div className={styles.accordionTitleRow} onClick={(e) => isEditingHeading && e.stopPropagation()}>
                      {isEditingHeading && sec.orderKey ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <input
                            type="text"
                            className={styles.input}
                            style={{ height: '26px', fontSize: '12px', padding: '2px 8px', width: '210px' }}
                            value={cv.designConfig?.sectionTitles?.[sec.orderKey] ?? sec.label}
                            onChange={(e) => updateCustomSectionTitle(sec.orderKey!, e.target.value)}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter' || e.key === 'Escape') {
                                setEditingTitleKey(null);
                              }
                            }}
                            autoFocus
                          />
                          <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingTitleKey(null);
                            }}
                            title="Done"
                          >
                            <Check size={13} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className={styles.accordionTitle}>{sec.label}</span>
                          {sec.orderKey && (
                            <button
                              type="button"
                              className={styles.iconBtn}
                              style={{ width: '22px', height: '22px', opacity: 0.7 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingTitleKey(sec.orderKey!);
                              }}
                              title={t('renameSection')}
                            >
                              <Pencil size={11} />
                            </button>
                          )}
                        </>
                      )}
                      {typeof sec.count === 'number' && (
                        <span className={styles.sectionCardBadge}>{sec.count}</span>
                      )}
                    </div>
                    <span className={styles.accordionDesc}>{sec.description}</span>
                  </div>
                </div>

                <div className={styles.accordionActions} onClick={(e) => e.stopPropagation()}>
                  {sec.orderKey && (
                    <>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        style={{ width: '24px', height: '24px' }}
                        onClick={() => moveSectionOrder(sec.orderKey!, 'up')}
                        title={t('moveUp')}
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        style={{ width: '24px', height: '24px' }}
                        onClick={() => moveSectionOrder(sec.orderKey!, 'down')}
                        title={t('moveDown')}
                      >
                        <ArrowDown size={12} />
                      </button>
                    </>
                  )}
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

              {isExpanded && <div className={styles.accordionContent}>{sec.component}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
