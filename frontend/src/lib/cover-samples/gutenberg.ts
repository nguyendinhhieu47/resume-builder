import type { CoverProfile } from './types.ts';

export const GUTENBERG: CoverProfile = {
  fullName: 'Johannes Gutenberg',
  title: 'Printing Founder | Went Viral in 1455',
  email: 'gutenberg@example.com',
  location: 'Mainz',
  summary:
    'Founder of a content platform with movable type and one very demanding first product. Cut the time to copy a book from years to weeks. Advice to other founders: read what the investor has written, and then print it.',
  experience: [
    {
      company: 'Gutenberg Press',
      position: 'Founder',
      location: 'Mainz',
      startDate: 'c. 1450',
      endDate: '1455',
      highlights: [
        'Launched with a Bible of nearly 1,300 pages. A leaflet would have been easier.',
        'Printed about 180 copies, which were selling quickly while still on the press.',
        'Combined metal type, oil-based ink and the idea of a wine press.',
        'Lost the workshop to the investor, Johann Fust, just as revenue arrived.',
      ],
    },
    {
      company: 'Pilgrim Mirrors',
      position: 'Co-Founder',
      location: 'Strasbourg',
      startDate: '1438',
      endDate: '1440',
      highlights: [
        'Made metal mirrors in volume for a great pilgrimage to Aachen.',
        'Ready one year early, as the event was postponed.',
        'Told the partners about a second, secret project, to keep spirits up.',
      ],
    },
    {
      company: 'Strasbourg Workshop',
      position: 'Goldsmith and Instructor',
      location: 'Strasbourg',
      startDate: '1434',
      endDate: '1444',
      highlights: [
        'Taught gem polishing to paying students.',
        'Learned to cut very small shapes in metal, which came in useful.',
      ],
    },
  ],
  education: [
    {
      institution: 'Mainz',
      degree: 'Family Trade',
      field: 'Metalwork and the Mint',
      startDate: 'c. 1410',
      endDate: 'c. 1420',
      highlights: ['No certificate. It would have had to be written by hand.'],
    },
  ],
  projects: [
    {
      name: 'Printed Forms',
      description: '1454–1455. Letters of indulgence with a blank space for the name.',
      highlights: ['An early case of “fill in and sign here”.'],
    },
    {
      name: 'Latin Grammar for Schools',
      description: '1450s. The Donatus, a steady seller to a captive audience.',
      highlights: ['Pupils were not consulted.'],
    },
  ],
  skills: [
    { name: 'Printing', level: 5, keywords: ['Movable Type', '42 Lines per Page', 'Oil-Based Ink'] },
    { name: 'Metalwork', level: 5, keywords: ['Casting', 'Alloys', 'Mirrors'] },
    { name: 'Scaling', level: 5, keywords: ['Paper', 'Vellum', 'Two Presses at Once'] },
    { name: 'Contract Reading', level: 1, keywords: ['Interest', 'Small Print'] },
  ],
  awards: [
    { title: 'Courtier, With Grain and Wine for Life', awarder: 'Archbishop of Mainz', date: '1465', description: 'A pension in kind.' },
  ],
  languages: [
    { language: 'German', fluency: 'native' },
    { language: 'Latin', fluency: 'professional' },
  ],
  interests: [{ name: 'Details', keywords: ['Fonts', 'Margins', 'Fonts Again'] }],
};
