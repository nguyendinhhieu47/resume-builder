/**
 * @file editor-panel.tsx
 * @description Drill-down CV editor: section overview -> entry list -> entry form.
 * What is open is stored in the shared `selection` (see lib/editor-selection.ts) so the preview
 * can highlight the same block. Keeps the industry preset switcher, section reordering (Up/Down)
 * and inline custom section heading overrides on the overview.
 */

'use client';

import React, { useEffect, useRef, useState } from 'react';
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
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  ArrowUp,
  ArrowDown,
  Pencil,
  Check,
  Plus,
  Eye,
  EyeOff,
  Trash2,
} from 'lucide-react';
import type { ResumeSectionOrderKey, SkillDisplayStyle } from '@/contracts/cv.contract';
import { InfoTooltip } from '@/components';
import {
  getIndustryCopy,
  resolveEffectiveSectionOrder,
  resolveSectionHeading,
} from '@/lib/resume-presets';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import {
  getEntrySummaries,
  isSameSelection,
  type EditorSelection,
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

const SKILL_DISPLAY_PILLS: ReadonlyArray<{
  id: SkillDisplayStyle | undefined;
  label: string;
}> = [
  { id: undefined, label: 'Auto' },
  { id: 'inline', label: 'Inline' },
  { id: 'pills', label: 'Pills' },
  { id: 'bars', label: 'Progress Bars' },
  { id: 'dots', label: 'Rating Dots' },
];

type SectionMeta = {
  /** `undefined` for the single-form header (Basics) section. */
  sectionId?: ListSectionId;
  orderKey?: ResumeSectionOrderKey;
  label: string;
  icon: React.ReactNode;
  count?: number;
  description: string;
  onAdd?: () => void;
  addLabel?: string;
};

export function EditorPanel({ builder }: EditorPanelProps) {
  const {
    cv,
    selection,
    setSelection,
    updateDesignConfig,
    moveSectionOrder,
    updateCustomSectionTitle,
    addProfile,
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
  const tExp = useTranslations('workbench.experience');
  const [editingTitleKey, setEditingTitleKey] = useState<ResumeSectionOrderKey | null>(null);
  // Several entries can be open at once; selection tracks the one opened/focused last.
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const scrollAreaRef = useRef<HTMLDivElement>(null);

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

  const effectiveBodyOrder = resolveEffectiveSectionOrder(cv.designConfig).filter(
    (k): k is Exclude<ResumeSectionOrderKey, 'summary'> => k !== 'summary'
  );

  const heading = (key: Exclude<ResumeSectionOrderKey, 'summary'>) =>
    resolveSectionHeading(key, cv.designConfig, t(key), locale);

  const bodySectionMap: Record<Exclude<ResumeSectionOrderKey, 'summary'>, SectionMeta> = {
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
  const profilesMeta: SectionMeta = {
    sectionId: 'profiles',
    label: t('profiles'),
    icon: <Link2 size={15} />,
    count: (cv.content.profiles || []).length,
    description: t('profilesDesc'),
    onAdd: () => addProfile(),
    addLabel: t('addProfile'),
  };

  const sectionsConfig: SectionMeta[] = [
    basicsMeta,
    profilesMeta,
    ...effectiveBodyOrder.map((k) => bodySectionMap[k]),
  ];

  const findMeta = (sectionId: ListSectionId): SectionMeta =>
    sectionsConfig.find((s) => s.sectionId === sectionId) ?? profilesMeta;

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

  if (resolvedSelection?.kind === 'header') {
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
        <div className={styles.sectionsScrollArea}>
          <BasicsForm builder={builder} embedded />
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
        <div ref={scrollAreaRef} className={styles.sectionsScrollArea}>
          {resolvedSelection.sectionId === 'skills' ? (
            <div className={styles.skillStyleBar}>
              <div className={styles.skillStyleBarHeader}>
                <span className={styles.skillStyleLabel}>Skill Display</span>
                <InfoTooltip
                  icon="lightbulb"
                  align="left"
                  title="Visual vs. ATS Skills"
                  content="Progress Bars and Rating Dots help SME recruiters scan proficiency quickly while keeping all skill keywords ATS-readable. Use Inline Text for strict enterprise ATS portals."
                />
              </div>
              <div className={styles.skillStylePills}>
                {SKILL_DISPLAY_PILLS.map((opt) => (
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
          {entries.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-tertiary)' }}>
              <p>{t('drillEmpty')}</p>
            </div>
          ) : (
            entries.map((entry, idx) => {
              const entryKey = `${resolvedSelection.sectionId}:${entry.id}`;
              const isSelectedEntry =
                resolvedSelection.kind === 'item' && resolvedSelection.itemId === entry.id;
              const isOpen = expandedKeys.has(entryKey) || isSelectedEntry;
              const toggleEntry = () => {
                setExpandedKeys((prev) => {
                  const next = new Set(prev);
                  if (resolvedSelection.kind === 'item') {
                    next.add(`${resolvedSelection.sectionId}:${resolvedSelection.itemId}`);
                  }
                  if (isOpen) next.delete(entryKey);
                  else next.add(entryKey);
                  return next;
                });
                setSelection(
                  isOpen
                    ? { kind: 'section', sectionId: resolvedSelection.sectionId }
                    : { kind: 'item', sectionId: resolvedSelection.sectionId, itemId: entry.id }
                );
              };

              return (
                <div
                  key={entry.id}
                  data-entry-id={entry.id}
                  className={`${styles.entryAccordionCard} ${isOpen ? styles.entryAccordionCardOpen : ''} ${isSelectedEntry ? styles.entryAccordionCardActive : ''} ${entry.hidden ? styles.entryAccordionCardHidden : ''}`}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    aria-expanded={isOpen}
                    className={styles.entryAccordionHeader}
                    onClick={toggleEntry}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleEntry();
                      }
                    }}
                  >
                    <div className={styles.drillRowMain}>
                      <span className={styles.sectionCardBadge}>{idx + 1}</span>
                      <div className={styles.drillRowText}>
                        <div className={styles.drillRowTitle}>{entry.title || t('drillUntitled')}</div>
                        {entry.subtitle ? <div className={styles.drillRowSub}>{entry.subtitle}</div> : null}
                      </div>
                    </div>
                    <div className={styles.drillRowActions}>
                      {entry.hidden ? (
                        <span className="badge badge--neutral" style={{ fontSize: '10px' }}>
                          {t('drillHidden')}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={(e) => {
                          e.stopPropagation();
                          sectionActions.toggleVisibility(entry.id);
                        }}
                        title={entry.hidden ? tExp('includePdf') : tExp('hidePdf')}
                        aria-label={entry.hidden ? tExp('includePdf') : tExp('hidePdf')}
                      >
                        {entry.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                      <button
                        type="button"
                        className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedKeys((prev) => {
                            const next = new Set(prev);
                            next.delete(entryKey);
                            return next;
                          });
                          sectionActions.remove(entry.id);
                        }}
                        title={tExp('deleteEntry')}
                        aria-label={tExp('deleteEntry')}
                      >
                        <Trash2 size={14} />
                      </button>
                      {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </div>
                  </div>
                  {isOpen ? (
                    <div
                      className={`${styles.entryAccordionBody} ${styles.entryMode}`}
                      onFocusCapture={() => {
                        const next: EditorSelection = {
                          kind: 'item',
                          sectionId: resolvedSelection.sectionId,
                          itemId: entry.id,
                        };
                        if (!isSameSelection(selection, next)) {
                          setSelection(next);
                        }
                      }}
                    >
                      {LIST_FORMS[resolvedSelection.sectionId]({ builder, embedded: true, entryId: entry.id })}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------- Overview */

  return (
    <div className={styles.unifiedContainer}>
      <div className={styles.sectionsScrollArea}>
        {sectionsConfig.map((sec) => {
          const isEditingHeading = sec.orderKey && editingTitleKey === sec.orderKey;
          return (
            <div
              key={sec.sectionId ?? 'basics'}
              className={styles.drillRow}
              role="button"
              tabIndex={0}
              onClick={() => !isEditingHeading && openSection(sec)}
              onKeyDown={(e) => {
                if (isEditingHeading) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openSection(sec);
                }
              }}
            >
              <div className={styles.drillRowMain}>
                <span className={styles.sectionIcon}>{sec.icon}</span>
                <div className={styles.drillRowText}>
                  {isEditingHeading && sec.orderKey ? (
                    <div
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        className={styles.input}
                        style={{ height: '26px', fontSize: '12px', padding: '2px 8px', width: '200px' }}
                        value={cv.designConfig?.sectionTitles?.[sec.orderKey] ?? sec.label}
                        onChange={(e) => updateCustomSectionTitle(sec.orderKey!, e.target.value)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter' || e.key === 'Escape') setEditingTitleKey(null);
                        }}
                        autoFocus
                      />
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => setEditingTitleKey(null)}
                        title="Done"
                      >
                        <Check size={13} />
                      </button>
                    </div>
                  ) : (
                    <div className={styles.accordionTitleRow}>
                      <span className={styles.accordionTitle}>{sec.label}</span>
                      {typeof sec.count === 'number' && (
                        <span className={styles.sectionCardBadge}>{sec.count}</span>
                      )}
                    </div>
                  )}
                  <span className={styles.accordionDesc}>{sec.description}</span>
                </div>
              </div>

              <div className={styles.drillRowActions} onClick={(e) => e.stopPropagation()}>
                {sec.orderKey && (
                  <>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      style={{ width: '24px', height: '24px' }}
                      onClick={() => setEditingTitleKey(sec.orderKey!)}
                      title={t('renameSection')}
                    >
                      <Pencil size={11} />
                    </button>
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
                <ChevronRight size={14} onClick={() => openSection(sec)} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
