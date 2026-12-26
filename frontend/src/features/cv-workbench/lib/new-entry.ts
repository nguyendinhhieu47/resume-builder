/**
 * @file new-entry.ts
 * @description What "add" puts into the CV: nothing the person has not typed. The fields say with
 * their placeholders what belongs there. Where there are bullet points, the first is ready.
 */

import type {
  AwardEntry,
  CertificationEntry,
  EducationEntry,
  ExperienceEntry,
  InterestEntry,
  LanguageEntry,
  ProjectEntry,
  ReferenceEntry,
  Skill,
  VolunteerEntry,
} from '@/contracts/cv.contract';

const blank = () => ({ id: crypto.randomUUID() as string, hidden: false });

export const newEntry = {
  experience: (): ExperienceEntry => ({
    ...blank(), company: '', position: '', location: '', startDate: '', endDate: null, isCurrentRole: false, highlights: [''],
  }),
  education: (): EducationEntry => ({
    ...blank(), institution: '', degree: '', field: '', startDate: '', endDate: '', gpa: '', highlights: [''],
  }),
  projects: (): ProjectEntry => ({
    ...blank(), name: '', description: '', url: '', technologies: [], highlights: [''],
  }),
  skills: (): Skill => ({ ...blank(), name: '', category: 'General', keywords: [] }),
  languages: (): LanguageEntry => ({ ...blank(), language: '', fluency: 'professional', certification: '' }),
  certifications: (): CertificationEntry => ({ ...blank(), title: '', issuer: '', date: '', url: '', description: '' }),
  awards: (): AwardEntry => ({ ...blank(), title: '', awarder: '', date: '', url: '', description: '' }),
  interests: (): InterestEntry => ({ ...blank(), name: '', keywords: [] }),
  volunteer: (): VolunteerEntry => ({
    ...blank(), organization: '', position: '', location: '', startDate: '', endDate: null, isCurrentRole: false, url: '', highlights: [''],
  }),
  references: (): ReferenceEntry => ({
    ...blank(), name: '', position: '', company: '', email: '', phone: '', description: '',
  }),
};
