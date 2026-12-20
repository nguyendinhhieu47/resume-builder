/**
 * @file editor-panel.tsx
 * @description Drill-down CV editor: section overview -> entry list -> entry form.
 * Composes `EditorSectionList` (Level 1) and `EditorEntryList` (Level 2) with shared
 * selection sync, Up/Down controls, and pointer drag-and-drop.
 */

'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  User,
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
  ChevronRight,
  ChevronLeft,
  Plus,
} from 'lucide-react';
import type { SkillDisplayStyle } from '@/contracts/cv.contract';
import { InfoTooltip } from '@/components';
import {
  getIndustryCopy,
  resolveEffectiveSectionOrder,
  resolveSectionHeading,
} from '@/lib/resume-presets';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import {
  getEntrySummaries,
  type ListSectionId,
} from '../../lib/editor-selection';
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
import {
  EditorSectionList,
  type BodySectionOrderKey,
  type SectionMeta,
} from './editor-section-list';
import { EditorEntryList } from './editor-entry-list';
import styles from './editor.module.css';

interface EditorPanelProps {
  builder: UseCvBuilderReturn;
}

type FormProps = { builder: UseCvBuilderReturn; embedded: true; entryId?: string };

const LIST_FORMS: Record<ListSectionId, (props: FormProps) => React.ReactElement> = {
  profiles: (p) => <ProfilesForm {...p} />,
  experience: (p) => <ExperienceForm {...p} />,
  education: (p) => <EducationForm {...p} />,
  skills: (p) => <SkillsForm {...p} />,
  projects: (p) => <ProjectsForm {...p} />,
  languages: (p) => <LanguagesForm {...p} />,
  awards: (p) => <AwardsForm {...p} />,
  certifications: (p) => <CertificationsForm {...p} />,
  interests: (p) => <InterestsForm {...p} />,
  volunteer: (p) => <VolunteerForm {...p} />,
  references: (p) => <ReferencesForm {...p} />,
};

export function EditorPanel({ builder }: EditorPanelProps) {
  const {
    cv,
    selection,
    setSelection,
    updateDesignConfig,
    moveSectionOrder,
    reorderSectionOrder,
    updateCustomSectionTitle,
    removeProfile,
    toggleProfileVisibility,
    addExperience,
    removeExperience,
    toggleExperienceVisibility,
    addEducation,
    removeEducation,
    toggleEducationVisibility,
    addSkill,
    removeSkill,
    toggleSkillVisibility,
    addProject,
    removeProject,
    toggleProjectVisibility,
    addLanguage,
    removeLanguage,
    toggleLanguageVisibility,
    addAward,
    removeAward,
    toggleAwardVisibility,
    addCertification,
    removeCertification,
    toggleCertificationVisibility,
    addInterest,
    removeInterest,
    toggleInterestVisibility,
    addVolunteer,
    removeVolunteer,
    toggleVolunteerVisibility,
    addReference,
    removeReference,
    toggleReferenceVisibility,
  } = builder;

  const locale = useLocale();
  const t = useTranslations('workbench.sections');
  const tBasics = useTranslations('workbench.basics');
  const tDesign = useTranslations('workbench.design');
  // Several entries can be open at once; selection tracks the one opened/focused last.
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      setExpandedKeys(new Set());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (selection?.kind !== 'item') return;
    const container = scrollAreaRef.current;
    if (!container) return;

    const rafId = window.requestAnimationFrame(() => {
      const rows = container.querySelectorAll<HTMLElement>('[data-entry-id]');
      let target: HTMLElement | null = null;
      for (const row of rows) {
        if (row.getAttribute('data-entry-id') === selection.itemId) {
          target = row;
          break;
        }
      }
      if (!target) return;
      const containerRect = container.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      if (targetRect.top < containerRect.top || targetRect.bottom > containerRect.bottom) {
        target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [selection]);

  const skillDisplayPills: ReadonlyArray<{
    id: SkillDisplayStyle | undefined;
    label: string;
  }> = [
    { id: undefined, label: tDesign('accentAuto') },
    { id: 'inline', label: tDesign('skillInline') },
    { id: 'pills', label: tDesign('skillPills') },
    { id: 'bars', label: tDesign('skillBars') },
    { id: 'dots', label: tDesign('skillDots') },
    { id: 'stars', label: tDesign('skillStars') },
  ];

  const effectiveBodyOrder = resolveEffectiveSectionOrder(cv.designConfig).filter(
    (k): k is BodySectionOrderKey => k !== 'summary'
  );

  const heading = (key: BodySectionOrderKey) =>
    resolveSectionHeading(key, cv.designConfig, t(key), locale);

  const bodySectionMap: Record<BodySectionOrderKey, SectionMeta> = {
    experience: {
      sectionId: 'experience',
      orderKey: 'experience',
      label: heading('experience'),
      icon: <Briefcase size={15} />,
      count: cv.content.experience.length,
      description: t('experienceDesc'),
      onAdd: addExperience,
      addLabel: t('addRole'),
    },
    projects: {
      sectionId: 'projects',
      orderKey: 'projects',
      label: heading('projects'),
      icon: <FolderKanban size={15} />,
      count: cv.content.projects.length,
      description: t('projectsDesc'),
      onAdd: addProject,
      addLabel: t('addProject'),
    },
    education: {
      sectionId: 'education',
      orderKey: 'education',
      label: heading('education'),
      icon: <GraduationCap size={15} />,
      count: cv.content.education.length,
      description: t('educationDesc'),
      onAdd: addEducation,
      addLabel: t('addDegree'),
    },
    skills: {
      sectionId: 'skills',
      orderKey: 'skills',
      label: heading('skills'),
      icon: <Zap size={15} />,
      count: cv.content.skills.length,
      description: t('skillsDesc'),
      onAdd: addSkill,
      addLabel: t('addGroup'),
    },
    languages: {
      sectionId: 'languages',
      orderKey: 'languages',
      label: heading('languages'),
      icon: <Languages size={15} />,
      count: (cv.content.languages || []).length,
      description: t('languagesDesc'),
      onAdd: addLanguage,
      addLabel: t('addLanguage'),
    },
    certifications: {
      sectionId: 'certifications',
      orderKey: 'certifications',
      label: heading('certifications'),
      icon: <Award size={15} />,
      count: (cv.content.certifications || []).length,
      description: t('certificationsDesc'),
      onAdd: addCertification,
      addLabel: t('addCertification'),
    },
    awards: {
      sectionId: 'awards',
      orderKey: 'awards',
      label: heading('awards'),
      icon: <Trophy size={15} />,
      count: (cv.content.awards || []).length,
      description: t('awardsDesc'),
      onAdd: addAward,
      addLabel: t('addAward'),
    },
    volunteer: {
      sectionId: 'volunteer',
      orderKey: 'volunteer',
      label: heading('volunteer'),
      icon: <HeartHandshake size={15} />,
      count: (cv.content.volunteer || []).length,
      description: t('volunteerDesc'),
      onAdd: addVolunteer,
      addLabel: t('addVolunteer'),
    },
    interests: {
      sectionId: 'interests',
      orderKey: 'interests',
      label: heading('interests'),
      icon: <Bookmark size={15} />,
      count: (cv.content.interests || []).length,
      description: t('interestsDesc'),
      onAdd: addInterest,
      addLabel: t('addInterest'),
    },
    references: {
      sectionId: 'references',
      orderKey: 'references',
      label: heading('references'),
      icon: <PhoneCall size={15} />,
      count: (cv.content.references || []).length,
      description: t('referencesDesc'),
      onAdd: addReference,
      addLabel: t('addReference'),
    },
  };

  const basicsMeta: SectionMeta = {
    label: t('basics'),
    icon: <User size={15} />,
    description: t('basicsDesc'),
  };

  const pinnedSections: SectionMeta[] = [basicsMeta];
  const bodySections: SectionMeta[] = effectiveBodyOrder.map((k) => bodySectionMap[k]);
  const sectionsConfig: SectionMeta[] = [...pinnedSections, ...bodySections];

  const findMeta = (sectionId: ListSectionId): SectionMeta =>
    sectionsConfig.find((s) => s.sectionId === sectionId) ??
    bodySections[0] ??
    bodySectionMap.experience;

  const openSection = (meta: SectionMeta) =>
    setSelection(meta.sectionId ? { kind: 'section', sectionId: meta.sectionId } : { kind: 'header' });

  const goBack = () => setSelection(null);

  // An entry that was deleted (or never existed) falls back to its section list.
  const resolvedSelection = (() => {
    if (selection?.kind !== 'item') return selection;
    const exists = getEntrySummaries(cv.content, selection.sectionId).some(
      (e) => e.id === selection.itemId
    );
    return exists ? selection : { kind: 'section' as const, sectionId: selection.sectionId };
  })();

  /* ---------------------------------------------------------------- Detail views */

  const renderBar = (crumbs: string[], trailing?: React.ReactNode) => (
    <div className={styles.drillBar}>
      <button
        type="button"
        className={styles.iconBtn}
        onClick={goBack}
        title={t('drillBack')}
        aria-label={t('drillBack')}
      >
        <ChevronLeft size={15} />
      </button>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: 1 }}>
        {crumbs.map((c, i) => (
          <React.Fragment key={`${c}-${i}`}>
            {i > 0 && <ChevronRight size={11} color="var(--text-tertiary)" />}
            <span
              className={`${styles.drillCrumb} ${i === crumbs.length - 1 ? styles.drillCrumbCurrent : ''}`}
            >
              {c}
            </span>
          </React.Fragment>
        ))}
      </div>
      {trailing}
    </div>
  );

  const isUnifiedBasicsRoute =
    resolvedSelection?.kind === 'header' ||
    ((resolvedSelection?.kind === 'section' || resolvedSelection?.kind === 'item') &&
      resolvedSelection.sectionId === 'profiles');

  if (isUnifiedBasicsRoute) {
    const industryTip = getIndustryCopy(cv.designConfig?.industry, locale).atsTipBody;
    return (
      <div className={styles.unifiedContainer}>
        {renderBar(
          [basicsMeta.label],
          <InfoTooltip
            icon="lightbulb"
            title={tBasics('atsTipTitle')}
            content={industryTip}
            align="right"
          />
        )}
        <div className={styles.sectionsScrollArea} data-editor-scroll="true">
          <BasicsForm
            builder={builder}
            embedded
            focusProfiles={resolvedSelection?.kind !== 'header'}
          />
        </div>
      </div>
    );
  }

  const entryActionsBySection: Record<
    ListSectionId,
    { toggleVisibility: (id: string) => void; remove: (id: string) => void }
  > = {
    profiles: { toggleVisibility: toggleProfileVisibility, remove: removeProfile },
    experience: { toggleVisibility: toggleExperienceVisibility, remove: removeExperience },
    education: { toggleVisibility: toggleEducationVisibility, remove: removeEducation },
    skills: { toggleVisibility: toggleSkillVisibility, remove: removeSkill },
    projects: { toggleVisibility: toggleProjectVisibility, remove: removeProject },
    languages: { toggleVisibility: toggleLanguageVisibility, remove: removeLanguage },
    awards: { toggleVisibility: toggleAwardVisibility, remove: removeAward },
    certifications: { toggleVisibility: toggleCertificationVisibility, remove: removeCertification },
    interests: { toggleVisibility: toggleInterestVisibility, remove: removeInterest },
    volunteer: { toggleVisibility: toggleVolunteerVisibility, remove: removeVolunteer },
    references: { toggleVisibility: toggleReferenceVisibility, remove: removeReference },
  };

  if (resolvedSelection?.kind === 'section' || resolvedSelection?.kind === 'item') {
    const meta = findMeta(resolvedSelection.sectionId);
    const entries = getEntrySummaries(cv.content, resolvedSelection.sectionId);
    const sectionActions = entryActionsBySection[resolvedSelection.sectionId];
    return (
      <div className={styles.unifiedContainer}>
        {renderBar(
          [meta.label],
          meta.onAdd && meta.addLabel ? (
            <button
              type="button"
              className="btn btn--secondary"
              style={{ fontSize: '11px', padding: '3px 10px', height: '26px' }}
              onClick={meta.onAdd}
            >
              <Plus size={12} />
              <span>{meta.addLabel}</span>
            </button>
          ) : undefined
        )}
        <div ref={scrollAreaRef} className={styles.sectionsScrollArea} data-editor-scroll="true">
          {resolvedSelection.sectionId === 'skills' ? (
            <div className={styles.skillStyleBar}>
              <div className={styles.skillStyleBarHeader}>
                <span className={styles.skillStyleLabel}>{tDesign('skillDisplay')}</span>
                <InfoTooltip
                  icon="lightbulb"
                  align="left"
                  title={tDesign('skillTooltipTitle')}
                  content={tDesign('skillTooltipContent')}
                />
              </div>
              <div className={styles.skillStylePills}>
                {skillDisplayPills.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    className={`${styles.skillStylePill} ${cv.designConfig?.skillStyle === opt.id ? styles.skillStylePillActive : ''}`}
                    onClick={() => updateDesignConfig({ skillStyle: opt.id })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <EditorEntryList
            builder={builder}
            sectionId={resolvedSelection.sectionId}
            entries={entries}
            resolvedSelection={resolvedSelection}
            expandedKeys={expandedKeys}
            setExpandedKeys={setExpandedKeys}
            scrollRef={scrollAreaRef}
            onToggleVisibility={sectionActions.toggleVisibility}
            onRemove={sectionActions.remove}
            renderForm={(entryId) =>
              LIST_FORMS[resolvedSelection.sectionId]({ builder, embedded: true, entryId })
            }
          />
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------- Overview */

  return (
    <div className={styles.unifiedContainer}>
      <div ref={scrollAreaRef} className={styles.sectionsScrollArea} data-editor-scroll="true">
        <EditorSectionList
          cv={cv}
          pinnedSections={pinnedSections}
          bodySections={bodySections}
          effectiveBodyOrder={effectiveBodyOrder}
          scrollRef={scrollAreaRef}
          onOpenSection={openSection}
          onMoveSection={moveSectionOrder}
          onReorderSection={reorderSectionOrder}
          onUpdateTitle={updateCustomSectionTitle}
        />
      </div>
    </div>
  );
}
