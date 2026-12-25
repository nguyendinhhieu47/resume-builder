import type { CoverProfile } from './types.ts';

export const LEONARDO: CoverProfile = {
  fullName: 'Leonardo da Vinci',
  title: 'Military Engineer & Architect | Can Also Paint',
  email: 'leonardo@example.com',
  phone: 'Letters only (hold to a mirror)',
  location: 'Milan',
  summary:
    'Engineer with experience in bridges, siege machines, canals and one very large horse. Strong starter with a growing portfolio of works in progress. Painting is available on request and is mentioned here, as in my first application, near the end.',
  experience: [
    {
      company: 'Francesco del Giocondo, silk merchant',
      position: 'Portrait Painter (freelance)',
      location: 'Florence',
      startDate: '1503',
      endDate: null,
      highlights: [
        'Portrait of the client’s wife, Lisa: nearly finished.',
        'Kept the client’s expectations open by never delivering the picture.',
        'Achieved a smile that stakeholders are still discussing.',
      ],
    },
    {
      company: 'Cesare Borgia',
      position: 'Architect and General Engineer',
      location: 'Romagna',
      startDate: '1502',
      endDate: '1503',
      highlights: [
        'Inspected every fortress in the territory of a manager known for short notice periods.',
        'Drew the town of Imola from above, centuries before anyone could check.',
      ],
    },
    {
      company: 'Court of Ludovico Sforza, Duke of Milan',
      position: 'Engineer, Painter and Head of Parties',
      location: 'Milan',
      startDate: '1482',
      endDate: '1499',
      highlights: [
        'Won the post with a ten-point letter on war machines; painting got a line near the end.',
        'Delivered The Last Supper (1495–1498) in an experimental technique that began to flake at once.',
        'Led the bronze horse project until the bronze became cannons.',
      ],
    },
  ],
  education: [
    {
      institution: 'Workshop of Andrea del Verrocchio',
      degree: 'Apprenticeship',
      field: 'Painting, Sculpture and Everything Else',
      startDate: 'c. 1466',
      endDate: '1472',
      highlights: ['Painted an angel in the master’s picture; the master is said to have put down his brush.'],
    },
  ],
  projects: [
    {
      name: 'Bridge for the Sultan',
      description: '1502. A single stone arch of about 280 metres across the Golden Horn.',
      highlights: ['Offered to Bayezid II in writing; not built.', 'A scale model was tested at MIT in 2019. It holds.'],
    },
  ],
  skills: [
    { name: 'Engineering', level: 5, keywords: ['Bridges', 'Siege Machines', 'Canals', 'Flight (Theory)'] },
    { name: 'Anatomy', level: 5, keywords: ['Muscles', 'Horses', 'Smiles'] },
    { name: 'Documentation', level: 5, keywords: ['Notebooks', 'Mirror Writing', 'To-Do Lists'] },
    { name: 'Painting', level: 5, keywords: ['Sfumato', 'Walls', 'Wives of Merchants'] },
    { name: 'Meeting Deadlines', level: 1, keywords: ['In Progress'] },
  ],
  awards: [
    { title: 'Author of an Early Known Job Application', awarder: 'Codex Atlanticus', date: 'c. 1482' },
  ],
  languages: [
    { language: 'Italian', fluency: 'native' },
    { language: 'Latin', fluency: 'elementary' },
  ],
  interests: [{ name: 'Birds', keywords: ['Watching Them', 'Joining Them'] }],
};
