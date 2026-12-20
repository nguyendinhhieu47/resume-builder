import type { Gender } from '../../contracts/cv.contract.ts';

export type SampleRoleId =
  | 'sales'
  | 'marketing-content'
  | 'accounting'
  | 'hr'
  | 'it-helpdesk'
  | 'customer-service'
  | 'design'
  | 'fresh-graduate';

type Fluency = 'native' | 'fluent' | 'professional' | 'intermediate' | 'elementary';

interface DatedEntry {
  startDate: string;
  endDate: string | null;
  highlights: string[];
}

/** Raw sample data, without entry ids; `createRoleSampleCv` turns it into CV content. */
export interface SampleProfile {
  title: string;
  personal: {
    fullName: string;
    title: string;
    email: string;
    phone: string;
    location: string;
    dateOfBirth: string;
    gender: Gender;
    objective: string;
  };
  experience: (DatedEntry & { company: string; position: string; location?: string })[];
  education: (DatedEntry & { institution: string; degree: string; field: string; gpa?: string })[];
  skills: { name: string; level: number }[];
  languages?: { language: string; fluency: Fluency; certification?: string }[];
  certifications?: { title: string; issuer: string; date: string }[];
  awards?: { title: string; awarder: string; date: string; description?: string }[];
  volunteer?: (DatedEntry & { organization: string; position: string })[];
  interests?: string[];
}
