'use client';

/**
 * @file pdf-popover-item-details.tsx
 * @description Quick-fill structured entry fields for the `+ Fields` button in the PDF block action bar,
 * allowing users to populate optional or currently-empty fields directly on the canvas.
 */

import React, { useState } from 'react';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { skillEntryId, type ListSectionId } from '../../lib/editor-selection';
import { parseCommaList } from '../../lib/inline-field-binding';
import styles from './pdf-composite-popover.module.css';

export interface ItemDetailsPopoverBodyProps {
  builder: UseCvBuilderReturn;
  sectionId: ListSectionId;
  itemId: string;
}

export function ItemDetailsPopoverBody({
  builder,
  sectionId,
  itemId,
}: ItemDetailsPopoverBodyProps) {
  const { cv } = builder;
  const [techDraft, setTechDraft] = useState<string | null>(null);

  if (sectionId === 'experience') {
    const exp = cv.content.experience.find((e) => e.id === itemId);
    if (!exp) return null;
    return (
      <>
        <div className={styles.field}>
          <label className={styles.label}>Role / Position</label>
          <input
            className={styles.input}
            value={exp.position}
            onChange={(e) => builder.updateExperience(exp.id, { position: e.target.value })}
          />
        </div>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label className={styles.label}>Company</label>
            <input
              className={styles.input}
              value={exp.company}
              onChange={(e) => builder.updateExperience(exp.id, { company: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Location</label>
            <input
              className={styles.input}
              placeholder="e.g. Ho Chi Minh City"
              value={exp.location ?? ''}
              onChange={(e) => builder.updateExperience(exp.id, { location: e.target.value })}
            />
          </div>
        </div>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label className={styles.label}>Start Date</label>
            <input
              className={styles.input}
              value={exp.startDate}
              onChange={(e) => builder.updateExperience(exp.id, { startDate: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>End Date</label>
            <input
              className={styles.input}
              disabled={exp.isCurrentRole}
              value={exp.isCurrentRole ? '' : exp.endDate ?? ''}
              placeholder={exp.isCurrentRole ? 'Present' : 'YYYY-MM'}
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
          <span>Current role (Present)</span>
        </label>
      </>
    );
  }

  if (sectionId === 'projects') {
    const prj = cv.content.projects.find((p) => p.id === itemId);
    if (!prj) return null;
    const displayTech = techDraft ?? (prj.technologies ?? []).join(', ');
    return (
      <>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label className={styles.label}>Project Name</label>
            <input
              className={styles.input}
              value={prj.name}
              onChange={(e) => builder.updateProject(prj.id, { name: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>URL / Link</label>
            <input
              className={styles.input}
              placeholder="https://github.com/..."
              value={prj.url ?? ''}
              onChange={(e) => builder.updateProject(prj.id, { url: e.target.value })}
            />
          </div>
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Technologies (comma separated)</label>
          <input
            className={styles.input}
            placeholder="Golang, Next.js, Kafka"
            value={displayTech}
            onChange={(e) => {
              setTechDraft(e.target.value);
              builder.updateProject(prj.id, { technologies: parseCommaList(e.target.value) });
            }}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Description</label>
          <textarea
            className={styles.textarea}
            placeholder="Brief project summary..."
            value={prj.description}
            onChange={(e) => builder.updateProject(prj.id, { description: e.target.value })}
          />
        </div>
      </>
    );
  }

  if (sectionId === 'education') {
    const edu = cv.content.education.find((e) => e.id === itemId);
    if (!edu) return null;
    return (
      <>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label className={styles.label}>Degree</label>
            <input
              className={styles.input}
              value={edu.degree}
              onChange={(e) => builder.updateEducation(edu.id, { degree: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Field of Study</label>
            <input
              className={styles.input}
              value={edu.field}
              onChange={(e) => builder.updateEducation(edu.id, { field: e.target.value })}
            />
          </div>
        </div>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label className={styles.label}>Institution</label>
            <input
              className={styles.input}
              value={edu.institution}
              onChange={(e) => builder.updateEducation(edu.id, { institution: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>GPA</label>
            <input
              className={styles.input}
              placeholder="e.g. 3.8/4.0"
              value={edu.gpa ?? ''}
              onChange={(e) => builder.updateEducation(edu.id, { gpa: e.target.value })}
            />
          </div>
        </div>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label className={styles.label}>Start Date</label>
            <input
              className={styles.input}
              value={edu.startDate}
              onChange={(e) => builder.updateEducation(edu.id, { startDate: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>End Date</label>
            <input
              className={styles.input}
              value={edu.endDate ?? ''}
              onChange={(e) =>
                builder.updateEducation(edu.id, { endDate: e.target.value || null })
              }
            />
          </div>
        </div>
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
            <label className={styles.label}>Position</label>
            <input
              className={styles.input}
              value={vol.position}
              onChange={(e) => builder.updateVolunteer(vol.id, { position: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Organization</label>
            <input
              className={styles.input}
              value={vol.organization}
              onChange={(e) => builder.updateVolunteer(vol.id, { organization: e.target.value })}
            />
          </div>
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Location</label>
          <input
            className={styles.input}
            value={vol.location ?? ''}
            onChange={(e) => builder.updateVolunteer(vol.id, { location: e.target.value })}
          />
        </div>
      </>
    );
  }

  if (sectionId === 'certifications') {
    const cert = (cv.content.certifications ?? []).find((c) => c.id === itemId);
    if (!cert) return null;
    return (
      <>
        <div className={styles.field}>
          <label className={styles.label}>Title</label>
          <input
            className={styles.input}
            value={cert.title}
            onChange={(e) => builder.updateCertification(cert.id, { title: e.target.value })}
          />
        </div>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label className={styles.label}>Issuer</label>
            <input
              className={styles.input}
              value={cert.issuer}
              onChange={(e) => builder.updateCertification(cert.id, { issuer: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Date</label>
            <input
              className={styles.input}
              value={cert.date}
              onChange={(e) => builder.updateCertification(cert.id, { date: e.target.value })}
            />
          </div>
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Score / Note</label>
          <input
            className={styles.input}
            value={cert.description ?? ''}
            onChange={(e) =>
              builder.updateCertification(cert.id, { description: e.target.value })
            }
          />
        </div>
      </>
    );
  }

  if (sectionId === 'awards') {
    const award = (cv.content.awards ?? []).find((a) => a.id === itemId);
    if (!award) return null;
    return (
      <>
        <div className={styles.field}>
          <label className={styles.label}>Title</label>
          <input
            className={styles.input}
            value={award.title}
            onChange={(e) => builder.updateAward(award.id, { title: e.target.value })}
          />
        </div>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label className={styles.label}>Awarder</label>
            <input
              className={styles.input}
              value={award.awarder}
              onChange={(e) => builder.updateAward(award.id, { awarder: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Date</label>
            <input
              className={styles.input}
              value={award.date}
              onChange={(e) => builder.updateAward(award.id, { date: e.target.value })}
            />
          </div>
        </div>
        <div className={styles.field}>
          <label className={styles.label}>URL</label>
          <input
            className={styles.input}
            value={award.url ?? ''}
            onChange={(e) => builder.updateAward(award.id, { url: e.target.value })}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Description</label>
          <textarea
            className={styles.textarea}
            value={award.description ?? ''}
            onChange={(e) => builder.updateAward(award.id, { description: e.target.value })}
          />
        </div>
      </>
    );
  }

  if (sectionId === 'references') {
    const ref = (cv.content.references ?? []).find((r) => r.id === itemId);
    if (!ref) return null;
    return (
      <>
        <div className={styles.field}>
          <label className={styles.label}>Name</label>
          <input
            className={styles.input}
            value={ref.name}
            onChange={(e) => builder.updateReference(ref.id, { name: e.target.value })}
          />
        </div>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label className={styles.label}>Position</label>
            <input
              className={styles.input}
              value={ref.position}
              onChange={(e) => builder.updateReference(ref.id, { position: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Company</label>
            <input
              className={styles.input}
              value={ref.company}
              onChange={(e) => builder.updateReference(ref.id, { company: e.target.value })}
            />
          </div>
        </div>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label className={styles.label}>Email</label>
            <input
              className={styles.input}
              value={ref.email ?? ''}
              onChange={(e) => builder.updateReference(ref.id, { email: e.target.value })}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Phone</label>
            <input
              className={styles.input}
              value={ref.phone ?? ''}
              onChange={(e) => builder.updateReference(ref.id, { phone: e.target.value })}
            />
          </div>
        </div>
      </>
    );
  }

  if (sectionId === 'skills') {
    const sk = cv.content.skills.find((s, i) => skillEntryId(s, i) === itemId);
    if (!sk) return null;
    return (
      <div className={styles.field}>
        <label className={styles.label}>Group Name</label>
        <input
          className={styles.input}
          value={sk.name}
          onChange={(e) =>
            builder.applyInlinePatch(`skill-name:${itemId}`, (prev) => ({
              ...prev,
              content: {
                ...prev.content,
                skills: prev.content.skills.map((s, i) =>
                  skillEntryId(s, i) === itemId ? { ...s, name: e.target.value } : s
                ),
              },
            }))
          }
        />
      </div>
    );
  }

  return null;
}
