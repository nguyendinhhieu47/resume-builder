'use client';

/**
 * @file pdf-composite-popover.tsx
 * @description Monochrome anchored popover editors for composite/structured CV fields
 * (Contact & Profiles, Date Range, Visual Skill bars/dots/pills, Education Degree/Field,
 * Language Fluency, Reference Role/Contact, and Entry Optional Fields).
 */

import React, { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff, Plus, Trash2, X } from 'lucide-react';
import type { LanguageEntry } from '@/contracts/cv.contract';
import type { PdfFieldPopoverKind } from '@/lib/pdf-engine/page-map';
import { levelToProficiency, resolveSkillLevel } from '@/lib/pdf-engine/template-specs';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { skillEntryId, type ListSectionId } from '../../lib/editor-selection';
import { ItemDetailsPopoverBody } from './pdf-popover-item-details';
import styles from './pdf-composite-popover.module.css';

export type CompositePopoverSpec =
  | {
      mode: 'field';
      popoverKind: PdfFieldPopoverKind;
      sectionId?: string;
      itemId?: string;
    }
  | {
      mode: 'item-details';
      sectionId: ListSectionId;
      itemId: string;
    };

export interface PdfCompositePopoverProps {
  spec: CompositePopoverSpec;
  anchorRect: { left: number; top: number; width: number; height: number };
  stackWidth: number;
  stackHeight: number;
  builder: UseCvBuilderReturn;
  title: string;
  doneLabel: string;
  onClose: () => void;
}

function ContactsPopoverBody({ builder }: { builder: UseCvBuilderReturn }) {
  const t = useTranslations('workbench.canvas');
  const tBasics = useTranslations('workbench.basics');
  const { personalInfo, profiles = [] } = builder.cv.content;
  return (
    <>
      <div className={styles.gridTwo}>
        <div className={styles.field}>
          <label className={styles.label}>{t('email')}</label>
          <input
            className={styles.input}
            type="email"
            value={personalInfo.email}
            onChange={(e) => builder.updatePersonalInfo('email', e.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label}>{t('phone')}</label>
          <input
            className={styles.input}
            value={personalInfo.phone ?? ''}
            onChange={(e) => builder.updatePersonalInfo('phone', e.target.value)}
          />
        </div>
      </div>
      <div className={styles.gridTwo}>
        <div className={styles.field}>
          <label className={styles.label}>{t('location')}</label>
          <input
            className={styles.input}
            value={personalInfo.location ?? ''}
            onChange={(e) => builder.updatePersonalInfo('location', e.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label}>{t('website')}</label>
          <input
            className={styles.input}
            value={personalInfo.website ?? ''}
            onChange={(e) => builder.updatePersonalInfo('website', e.target.value)}
          />
        </div>
      </div>

      <div className={styles.gridTwo}>
        <div className={styles.field}>
          <label className={styles.label}>{tBasics('dateOfBirth')}</label>
          <input
            className={styles.input}
            value={personalInfo.dateOfBirth ?? ''}
            placeholder={tBasics('dateOfBirthPlaceholder')}
            onChange={(e) => builder.updatePersonalInfo('dateOfBirth', e.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label}>{tBasics('gender')}</label>
          <select
            className={styles.input}
            value={personalInfo.gender ?? ''}
            onChange={(e) => builder.updatePersonalInfo('gender', e.target.value)}
          >
            <option value="">{tBasics('genderUnset')}</option>
            <option value="male">{tBasics('genderMale')}</option>
            <option value="female">{tBasics('genderFemale')}</option>
            <option value="other">{tBasics('genderOther')}</option>
          </select>
        </div>
      </div>

      <div className={styles.sectionRowHeader}>
        <span className={styles.label}>{t('socialProfiles', { count: profiles.length })}</span>
        <button
          type="button"
          className={styles.pillBtn}
          onClick={() => builder.addProfile('GitHub')}
        >
          <Plus size={12} />
          <span>{t('add')}</span>
        </button>
      </div>

      {profiles.map((pf) => (
        <div key={pf.id} className={styles.profileCard}>
          <div className={styles.profileCardTop}>
            <input
              className={styles.input}
              placeholder={t('networkPlaceholder')}
              value={pf.network}
              onChange={(e) => builder.updateProfile(pf.id, { network: e.target.value })}
            />
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => builder.toggleProfileVisibility(pf.id)}
              title={pf.hidden ? t('show') : t('hide')}
            >
              {pf.hidden ? <EyeOff size={12} /> : <Eye size={12} />}
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => builder.removeProfile(pf.id)}
              title={t('delete')}
            >
              <Trash2 size={12} />
            </button>
          </div>
          <div className={styles.gridTwo}>
            <input
              className={styles.input}
              placeholder={t('handlePlaceholder')}
              value={pf.username ?? ''}
              onChange={(e) => builder.updateProfile(pf.id, { username: e.target.value })}
            />
            <input
              className={styles.input}
              placeholder={t('urlPlaceholder')}
              value={pf.url}
              onChange={(e) => builder.updateProfile(pf.id, { url: e.target.value })}
            />
          </div>
        </div>
      ))}
    </>
  );
}

function DatesPopoverBody({
  builder,
  sectionId,
  itemId,
}: {
  builder: UseCvBuilderReturn;
  sectionId: string;
  itemId: string;
}) {
  const t = useTranslations('workbench.canvas');
  const { cv } = builder;
  if (sectionId === 'experience') {
    const exp = cv.content.experience.find((e) => e.id === itemId);
    if (!exp) return null;
    return (
      <>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label className={styles.label}>{t('startDate')}</label>
            <input
              className={styles.input}
              value={exp.startDate}
              onChange={(e) => builder.updateExperience(exp.id, { startDate: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>{t('endDate')}</label>
            <input
              className={styles.input}
              disabled={exp.isCurrentRole}
              placeholder={exp.isCurrentRole ? t('presentPlaceholder') : 'YYYY-MM'}
              value={exp.isCurrentRole ? '' : exp.endDate ?? ''}
              onChange={(e) =>
                builder.updateExperience(exp.id, { endDate: e.target.value || null })
              }
            />
          </div>
        </div>
        <label className={styles.checkRow}>
          <input
            type="checkbox"
            checked={Boolean(exp.isCurrentRole)}
            onChange={(e) =>
              builder.updateExperience(exp.id, { isCurrentRole: e.target.checked })
            }
          />
          <span>{t('currentlyWorkHere')}</span>
        </label>
      </>
    );
  }

  if (sectionId === 'volunteer') {
    const vol = (cv.content.volunteer ?? []).find((v) => v.id === itemId);
    if (!vol) return null;
    return (
      <>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label className={styles.label}>{t('startDate')}</label>
            <input
              className={styles.input}
              value={vol.startDate}
              onChange={(e) => builder.updateVolunteer(vol.id, { startDate: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>{t('endDate')}</label>
            <input
              className={styles.input}
              disabled={vol.isCurrentRole}
              placeholder={vol.isCurrentRole ? t('presentPlaceholder') : 'YYYY-MM'}
              value={vol.isCurrentRole ? '' : vol.endDate ?? ''}
              onChange={(e) =>
                builder.updateVolunteer(vol.id, { endDate: e.target.value || null })
              }
            />
          </div>
        </div>
        <label className={styles.checkRow}>
          <input
            type="checkbox"
            checked={Boolean(vol.isCurrentRole)}
            onChange={(e) => builder.updateVolunteer(vol.id, { isCurrentRole: e.target.checked })}
          />
          <span>{t('currentlyActive')}</span>
        </label>
      </>
    );
  }

  if (sectionId === 'education') {
    const edu = cv.content.education.find((e) => e.id === itemId);
    if (!edu) return null;
    return (
      <div className={styles.gridTwo}>
        <div className={styles.field}>
          <label className={styles.label}>{t('startDate')}</label>
          <input
            className={styles.input}
            value={edu.startDate}
            onChange={(e) => builder.updateEducation(edu.id, { startDate: e.target.value })}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label}>{t('endDate')}</label>
          <input
            className={styles.input}
            placeholder={`YYYY-MM / ${t('presentPlaceholder')}`}
            value={edu.endDate ?? ''}
            onChange={(e) => builder.updateEducation(edu.id, { endDate: e.target.value || null })}
          />
        </div>
      </div>
    );
  }

  return null;
}

function VisualSkillPopoverBody({
  builder,
  itemId,
}: {
  builder: UseCvBuilderReturn;
  itemId: string;
}) {
  const t = useTranslations('workbench.canvas');
  const [newKw, setNewKw] = useState('');
  const skillIndex = builder.cv.content.skills.findIndex(
    (s, idx) => skillEntryId(s, idx) === itemId
  );
  const skill = skillIndex >= 0 ? builder.cv.content.skills[skillIndex] : undefined;
  if (!skill) return null;

  const currentLevel = resolveSkillLevel(skill).level;

  const patchTargetSkill = (
    coalesceKey: string,
    updater: (s: (typeof builder.cv.content.skills)[number]) => (typeof builder.cv.content.skills)[number]
  ) => {
    builder.applyInlinePatch(coalesceKey, (prev) => ({
      ...prev,
      content: {
        ...prev.content,
        skills: prev.content.skills.map((s, idx) => (idx === skillIndex ? updater(s) : s)),
      },
    }));
  };

  const commitKeyword = () => {
    const trimmed = newKw.trim();
    if (!trimmed) return;
    patchTargetSkill(`skill-kw-add:${itemId}:${Date.now()}`, (s) => ({
      ...s,
      keywords: [...(s.keywords ?? []), trimmed],
    }));
    setNewKw('');
  };

  return (
    <>
      <div className={styles.field}>
        <label className={styles.label}>{t('skillGroupName')}</label>
        <input
          className={styles.input}
          value={skill.name}
          onChange={(e) =>
            patchTargetSkill(`skill-name:${itemId}`, (s) => ({ ...s, name: e.target.value }))
          }
        />
      </div>

      <div className={styles.field}>
        <label className={styles.label}>{t('skillLevel')} ({currentLevel}/5)</label>
        <div className={styles.levelRow}>
          {[1, 2, 3, 4, 5].map((lvl) => (
            <button
              key={lvl}
              type="button"
              className={`${styles.levelPill} ${currentLevel === lvl ? styles.levelPillActive : ''}`}
              onClick={() =>
                patchTargetSkill(`skill-lvl:${itemId}:${lvl}`, (s) => ({
                  ...s,
                  level: lvl,
                  proficiency: levelToProficiency(lvl),
                }))
              }
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.field}>
        <label className={styles.label}>{t('keywordsCsv')}</label>
        <div className={styles.chipsWrap}>
          {(skill.keywords ?? []).map((kw, idx) => (
            <span key={`${kw}-${idx}`} className={styles.chip}>
              <span>{kw}</span>
              <button
                type="button"
                className={styles.chipRemove}
                onClick={() =>
                  patchTargetSkill(`skill-kw-rm:${itemId}:${idx}`, (s) => ({
                    ...s,
                    keywords: (s.keywords ?? []).filter((_, kIdx) => kIdx !== idx),
                  }))
                }
                aria-label={`${t('delete')} ${kw}`}
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
        <div className={styles.chipInputRow}>
          <input
            className={styles.input}
            placeholder={t('keywordsCsv')}
            value={newKw}
            onChange={(e) => setNewKw(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                commitKeyword();
              }
            }}
          />
          <button type="button" className={styles.pillBtn} onClick={commitKeyword}>
            <Plus size={12} />
          </button>
        </div>
      </div>
    </>
  );
}

export function PdfCompositePopover({
  spec,
  anchorRect,
  stackWidth,
  stackHeight,
  builder,
  title,
  doneLabel,
  onClose,
}: PdfCompositePopoverProps) {
  const tCanvas = useTranslations('workbench.canvas');
  const tLang = useTranslations('workbench.languages');
  const cardRef = useRef<HTMLDivElement | null>(null);

  const fluencyOptions: Array<{ value: LanguageEntry['fluency']; label: string }> = [
    { value: 'native', label: tLang('fluencyNative') },
    { value: 'fluent', label: tLang('fluencyFluent') },
    { value: 'professional', label: tLang('fluencyProfessional') },
    { value: 'intermediate', label: tLang('fluencyIntermediate') },
    { value: 'elementary', label: tLang('fluencyElementary') },
  ];

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (!cardRef.current) return;
      if (!cardRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const cardWidth = Math.min(340, Math.max(240, stackWidth - 16));
  const clampedLeft = Math.max(
    8,
    Math.min(anchorRect.left, Math.max(8, stackWidth - cardWidth - 8))
  );
  const placeBelow = anchorRect.top + anchorRect.height + 260 <= stackHeight || anchorRect.top < 240;
  const cardTop = placeBelow
    ? anchorRect.top + anchorRect.height + 8
    : Math.max(8, anchorRect.top - 220);

  const renderContent = () => {
    if (spec.mode === 'item-details') {
      return (
        <ItemDetailsPopoverBody
          builder={builder}
          sectionId={spec.sectionId}
          itemId={spec.itemId}
        />
      );
    }

    const { popoverKind, sectionId = '', itemId = '' } = spec;
    switch (popoverKind) {
      case 'contacts':
        return <ContactsPopoverBody builder={builder} />;
      case 'dates':
        return <DatesPopoverBody builder={builder} sectionId={sectionId} itemId={itemId} />;
      case 'skill-visual':
        return <VisualSkillPopoverBody builder={builder} itemId={itemId} />;
      case 'edu-degree': {
        const edu = builder.cv.content.education.find((e) => e.id === itemId);
        if (!edu) return null;
        return (
          <div className={styles.gridTwo}>
            <div className={styles.field}>
              <label className={styles.label}>{tCanvas('degree')}</label>
              <input
                className={styles.input}
                value={edu.degree}
                onChange={(e) => builder.updateEducation(edu.id, { degree: e.target.value })}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>{tCanvas('fieldOfStudy')}</label>
              <input
                className={styles.input}
                value={edu.field}
                onChange={(e) => builder.updateEducation(edu.id, { field: e.target.value })}
              />
            </div>
          </div>
        );
      }
      case 'language': {
        const lang = (builder.cv.content.languages ?? []).find((l) => l.id === itemId);
        if (!lang) return null;
        return (
          <>
            <div className={styles.field}>
              <label className={styles.label}>{tCanvas('language')}</label>
              <input
                className={styles.input}
                value={lang.language}
                onChange={(e) => builder.updateLanguage(lang.id, { language: e.target.value })}
              />
            </div>
            <div className={styles.gridTwo}>
              <div className={styles.field}>
                <label className={styles.label}>{tCanvas('fluency')}</label>
                <select
                  className={styles.select}
                  value={lang.fluency}
                  onChange={(e) =>
                    builder.updateLanguage(lang.id, {
                      fluency: e.target.value as LanguageEntry['fluency'],
                    })
                  }
                >
                  {fluencyOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.field}>
                <label className={styles.label}>{tCanvas('certification')}</label>
                <input
                  className={styles.input}
                  placeholder="e.g. IELTS 8.0"
                  value={lang.certification ?? ''}
                  onChange={(e) =>
                    builder.updateLanguage(lang.id, { certification: e.target.value })
                  }
                />
              </div>
            </div>
          </>
        );
      }
      case 'ref-role': {
        const ref = (builder.cv.content.references ?? []).find((r) => r.id === itemId);
        if (!ref) return null;
        return (
          <div className={styles.gridTwo}>
            <div className={styles.field}>
              <label className={styles.label}>{tCanvas('rolePosition')}</label>
              <input
                className={styles.input}
                value={ref.position}
                onChange={(e) => builder.updateReference(ref.id, { position: e.target.value })}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>{tCanvas('company')}</label>
              <input
                className={styles.input}
                value={ref.company}
                onChange={(e) => builder.updateReference(ref.id, { company: e.target.value })}
              />
            </div>
          </div>
        );
      }
      case 'ref-contact': {
        const ref = (builder.cv.content.references ?? []).find((r) => r.id === itemId);
        if (!ref) return null;
        return (
          <div className={styles.gridTwo}>
            <div className={styles.field}>
              <label className={styles.label}>{tCanvas('email')}</label>
              <input
                className={styles.input}
                value={ref.email ?? ''}
                onChange={(e) => builder.updateReference(ref.id, { email: e.target.value })}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>{tCanvas('phone')}</label>
              <input
                className={styles.input}
                value={ref.phone ?? ''}
                onChange={(e) => builder.updateReference(ref.id, { phone: e.target.value })}
              />
            </div>
          </div>
        );
      }
    }
  };

  return (
    <div
      ref={cardRef}
      className={styles.popoverCard}
      style={{
        left: `${clampedLeft}px`,
        top: `${cardTop}px`,
        width: `${cardWidth}px`,
      }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className={styles.header}>
        <span className={styles.title}>{title}</span>
        <button type="button" className={styles.doneBtn} onClick={onClose}>
          {doneLabel}
        </button>
      </div>
      <div className={styles.body}>{renderContent()}</div>
    </div>
  );
}
