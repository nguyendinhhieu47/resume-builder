'use client';

/**
 * @file pdf-popover-item-details.tsx
 * @description The fields of a whole entry, also those that are empty and therefore not on the page.
 */

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { TextField } from '@/components/text-field';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import type { ListSectionId } from '../../lib/editor-selection';
import { parseCommaList } from '../../lib/inline-field-binding';
import styles from './pdf-composite-popover.module.css';
import { DateFields } from './popover-dates';
import { DegreeFields, RefereeContactFields, RefereeRoleFields } from './popover-fields';
import { SkillNameField } from './popover-skill';

interface DetailsProps {
  builder: UseCvBuilderReturn;
  itemId: string;
}

function JobDetails({ builder, itemId }: DetailsProps) {
  const t = useTranslations('workbench.canvas');
  const job = builder.cv.content.experience.find((entry) => entry.id === itemId);
  if (!job) return null;
  return (
    <>
      <TextField
        label={t('rolePosition')}
        value={job.position}
        onChange={(position) => builder.updateExperience(itemId, { position })}
      />
      <div className={styles.pair}>
        <TextField
          label={t('company')}
          value={job.company}
          onChange={(company) => builder.updateExperience(itemId, { company })}
        />
        <TextField
          label={t('location')}
          value={job.location ?? ''}
          onChange={(location) => builder.updateExperience(itemId, { location })}
        />
      </div>
      <DateFields
        value={job}
        currentLabel={t('currentlyWorkHere')}
        onChange={(patch) => builder.updateExperience(itemId, patch)}
      />
    </>
  );
}

function ProjectDetails({ builder, itemId }: DetailsProps) {
  const t = useTranslations('workbench.canvas');
  // What was typed: the stored list has no trailing comma or space.
  const [technologies, setTechnologies] = useState<string | null>(null);
  const project = builder.cv.content.projects.find((entry) => entry.id === itemId);
  if (!project) return null;
  return (
    <>
      <div className={styles.pair}>
        <TextField
          label={t('projectName')}
          value={project.name}
          onChange={(name) => builder.updateProject(itemId, { name })}
        />
        <TextField
          label={t('urlLink')}
          type="url"
          placeholder="https://github.com/..."
          value={project.url ?? ''}
          onChange={(url) => builder.updateProject(itemId, { url })}
        />
      </div>
      <TextField
        label={t('sourceUrlLink')}
        type="url"
        placeholder="https://github.com/..."
        value={project.sourceUrl ?? ''}
        onChange={(sourceUrl) => builder.updateProject(itemId, { sourceUrl })}
      />
      <TextField
        label={t('technologiesCsv')}
        placeholder="Golang, Next.js, Kafka"
        value={technologies ?? (project.technologies ?? []).join(', ')}
        onChange={(text) => {
          setTechnologies(text);
          builder.updateProject(itemId, { technologies: parseCommaList(text) });
        }}
      />
      <TextField
        label={t('description')}
        multiline
        rows={2}
        value={project.description}
        onChange={(description) => builder.updateProject(itemId, { description })}
      />
    </>
  );
}

function SchoolDetails({ builder, itemId }: DetailsProps) {
  const t = useTranslations('workbench.canvas');
  const school = builder.cv.content.education.find((entry) => entry.id === itemId);
  if (!school) return null;
  return (
    <>
      <DegreeFields builder={builder} itemId={itemId} />
      <div className={styles.pair}>
        <TextField
          label={t('institution')}
          value={school.institution}
          onChange={(institution) => builder.updateEducation(itemId, { institution })}
        />
        <TextField
          label={t('gpa')}
          placeholder="3.8/4.0"
          value={school.gpa ?? ''}
          onChange={(gpa) => builder.updateEducation(itemId, { gpa })}
        />
      </div>
      <DateFields value={school} onChange={(patch) => builder.updateEducation(itemId, patch)} />
    </>
  );
}

function VolunteerDetails({ builder, itemId }: DetailsProps) {
  const t = useTranslations('workbench.volunteer');
  const role = (builder.cv.content.volunteer ?? []).find((entry) => entry.id === itemId);
  if (!role) return null;
  return (
    <>
      <div className={styles.pair}>
        <TextField
          label={t('position')}
          value={role.position}
          onChange={(position) => builder.updateVolunteer(itemId, { position })}
        />
        <TextField
          label={t('organization')}
          value={role.organization}
          onChange={(organization) => builder.updateVolunteer(itemId, { organization })}
        />
      </div>
      <TextField
        label={t('location')}
        value={role.location ?? ''}
        onChange={(location) => builder.updateVolunteer(itemId, { location })}
      />
    </>
  );
}

function CertificationDetails({ builder, itemId }: DetailsProps) {
  const t = useTranslations('workbench.canvas');
  const tCerts = useTranslations('workbench.certifications');
  const cert = (builder.cv.content.certifications ?? []).find((entry) => entry.id === itemId);
  if (!cert) return null;
  return (
    <>
      <TextField
        label={tCerts('title')}
        value={cert.title}
        onChange={(title) => builder.updateCertification(itemId, { title })}
      />
      <div className={styles.pair}>
        <TextField
          label={tCerts('issuer')}
          value={cert.issuer}
          onChange={(issuer) => builder.updateCertification(itemId, { issuer })}
        />
        <TextField
          label={tCerts('date')}
          value={cert.date}
          onChange={(date) => builder.updateCertification(itemId, { date })}
        />
      </div>
      <TextField
        label={t('summaryNote')}
        value={cert.description ?? ''}
        onChange={(description) => builder.updateCertification(itemId, { description })}
      />
    </>
  );
}

function AwardDetails({ builder, itemId }: DetailsProps) {
  const t = useTranslations('workbench.canvas');
  const tAwards = useTranslations('workbench.awards');
  const award = (builder.cv.content.awards ?? []).find((entry) => entry.id === itemId);
  if (!award) return null;
  return (
    <>
      <TextField
        label={tAwards('title')}
        value={award.title}
        onChange={(title) => builder.updateAward(itemId, { title })}
      />
      <div className={styles.pair}>
        <TextField
          label={tAwards('awarder')}
          value={award.awarder}
          onChange={(awarder) => builder.updateAward(itemId, { awarder })}
        />
        <TextField
          label={tAwards('date')}
          value={award.date}
          onChange={(date) => builder.updateAward(itemId, { date })}
        />
      </div>
      <TextField
        label={t('urlLink')}
        type="url"
        value={award.url ?? ''}
        onChange={(url) => builder.updateAward(itemId, { url })}
      />
      <TextField
        label={t('description')}
        multiline
        rows={2}
        value={award.description ?? ''}
        onChange={(description) => builder.updateAward(itemId, { description })}
      />
    </>
  );
}

function RefereeDetails({ builder, itemId }: DetailsProps) {
  const t = useTranslations('workbench.references');
  const referee = (builder.cv.content.references ?? []).find((entry) => entry.id === itemId);
  if (!referee) return null;
  return (
    <>
      <TextField
        label={t('name')}
        value={referee.name}
        onChange={(name) => builder.updateReference(itemId, { name })}
      />
      <RefereeRoleFields builder={builder} itemId={itemId} />
      <RefereeContactFields builder={builder} itemId={itemId} />
    </>
  );
}

const DETAILS: Partial<Record<ListSectionId, typeof JobDetails>> = {
  experience: JobDetails,
  projects: ProjectDetails,
  education: SchoolDetails,
  volunteer: VolunteerDetails,
  certifications: CertificationDetails,
  awards: AwardDetails,
  references: RefereeDetails,
  skills: SkillNameField,
};

export function ItemDetails({ sectionId, ...props }: DetailsProps & { sectionId: ListSectionId }) {
  const Details = DETAILS[sectionId];
  return Details ? <Details {...props} /> : null;
}
