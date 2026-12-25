export type CoverFigureId =
  | 'leonardo'
  | 'ada'
  | 'babbage'
  | 'napoleon'
  | 'newton'
  | 'shakespeare'
  | 'nightingale'
  | 'darwin'
  | 'eiffel'
  | 'sun-tzu'
  | 'gutenberg'
  | 'machiavelli'
  | 'galileo'
  | 'michelangelo'
  | 'cleopatra'
  | 'mozart';

type Fluency = 'native' | 'fluent' | 'professional' | 'intermediate' | 'elementary';

/**
 * The CV of a historical figure, for the pictures of the templates only. The events and years are
 * true; the voice is a joke. Dates are printed as typed; `endDate: null` prints "Present".
 */
export interface CoverProfile {
  fullName: string;
  title: string;
  email: string;
  phone?: string;
  location: string;
  summary: string;
  experience: {
    company: string;
    position: string;
    location: string;
    startDate: string;
    endDate: string | null;
    highlights: string[];
  }[];
  education: {
    institution: string;
    degree: string;
    field: string;
    startDate: string;
    endDate: string;
    highlights: string[];
  }[];
  projects: { name: string; description: string; highlights: string[] }[];
  skills: { name: string; level: number; keywords: string[] }[];
  awards: { title: string; awarder: string; date: string; description?: string }[];
  languages: { language: string; fluency: Fluency }[];
  interests: { name: string; keywords: string[] }[];
}
