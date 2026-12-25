import type { CoverProfile } from './types.ts';

export const NIGHTINGALE: CoverProfile = {
  fullName: 'Florence Nightingale',
  title: 'Nurse & Statistician | Saves Lives With Charts',
  email: 'florence@example.com',
  location: 'London',
  summary:
    'Healthcare leader who fixed a hospital with soap, drains and a diagram. Known for the lamp, but the real work was done with the spreadsheet. Writes to ministers daily and expects a reply.',
  experience: [
    {
      company: 'Nightingale Training School',
      position: 'Founder',
      location: 'St Thomas’ Hospital, London',
      startDate: '1860',
      endDate: null,
      highlights: [
        'Opened a school that turned nursing into a trained profession.',
        'Started with ten students and very clear views on fresh air.',
        'Guided the school by letter, in quantities that kept the post office busy.',
      ],
    },
    {
      company: 'Royal Commission on the Health of the Army',
      position: 'Data Lead (unofficial)',
      location: 'London',
      startDate: '1857',
      endDate: '1858',
      highlights: [
        'Drew mortality as coloured wedges, so that the point could not be missed.',
        'Showed that most deaths came from preventable disease, not wounds.',
        'Designed the chart for readers who skip tables, including ministers.',
      ],
    },
    {
      company: 'British Army Hospital',
      position: 'Superintendent of Nurses',
      location: 'Scutari',
      startDate: '1854',
      endDate: '1856',
      highlights: [
        'Arrived with 38 nurses and found neither soap, towels nor a welcome.',
        'Set up kitchens, a laundry and records that agreed with each other.',
        'Made night rounds with a lamp, later the best-known part of the job.',
      ],
    },
  ],
  education: [
    {
      institution: 'Institution of Deaconesses, Kaiserswerth',
      degree: 'Nursing Training',
      field: 'Care of the Sick',
      startDate: 'July 1851',
      endDate: 'October 1851',
      highlights: ['Attended against the wishes of the family.'],
    },
  ],
  projects: [
    {
      name: 'Notes on Nursing',
      description: '1859. A handbook for anyone who looks after anyone.',
      highlights: ['Chapter one is about opening a window.'],
    },
    {
      name: 'Standard Hospital Forms',
      description: '1860. One way of counting patients for all hospitals.',
      highlights: ['Presented to an international congress of people who enjoy forms.'],
    },
  ],
  skills: [
    { name: 'Statistics', level: 5, keywords: ['Mortality Tables', 'Polar Area Diagrams', 'Averages'] },
    { name: 'Hospital Management', level: 5, keywords: ['Ventilation', 'Drains', 'Clean Linen'] },
    { name: 'Persuasion', level: 5, keywords: ['Ministers', 'Generals', 'Queen Victoria'] },
    { name: 'Writing', level: 5, keywords: ['Reports', 'Notes on Nursing', 'Thousands of Letters'] },
  ],
  awards: [
    { title: 'First Woman Elected to the Society', awarder: 'Statistical Society of London', date: '1858' },
    { title: 'Order of Merit', awarder: 'King Edward VII', date: '1907', description: 'First woman to receive it.' },
  ],
  languages: [
    { language: 'English', fluency: 'native' },
    { language: 'French', fluency: 'fluent' },
    { language: 'Italian', fluency: 'fluent' },
  ],
  interests: [{ name: 'Companions', keywords: ['Cats', 'Athena the Owl (Pocket Size)'] }],
};
