import type { CoverProfile } from './types.ts';

export const MOZART: CoverProfile = {
  fullName: 'Wolfgang Amadeus Mozart',
  title: 'Composer | 30 Years’ Experience at 35',
  email: 'mozart@example.com',
  location: 'Vienna',
  summary:
    'Composer with more than 600 works and a start date at the age of five. Fast, precise and usually finished shortly before the audience sits down. The right number of notes, neither more nor fewer.',
  experience: [
    {
      company: 'Freelance',
      position: 'Composer, Pianist and Teacher',
      location: 'Vienna',
      startDate: '1781',
      endDate: '1791',
      highlights: [
        'Released The Marriage of Figaro, Don Giovanni and The Magic Flute.',
        'Wrote the Don Giovanni overture the night before the premiere. The ink was the only thing in a hurry.',
        'Completed three great symphonies in one summer (1788), next to the day job.',
      ],
    },
    {
      company: 'Archbishop of Salzburg',
      position: 'Concertmaster and Court Organist',
      location: 'Salzburg',
      startDate: '1769',
      endDate: '1781',
      highlights: [
        'Seated at table below the valets and above the cooks.',
        'Asked to leave; the exit interview was a kick from Count Arco.',
      ],
    },
    {
      company: 'Mozart Family Tour',
      position: 'Child Prodigy',
      location: 'Munich, Paris, London, The Hague',
      startDate: '1763',
      endDate: '1766',
      highlights: [
        'Played for the courts of Europe with a sister, a father and a cloth over the keys.',
        'Wrote a first symphony in London, aged eight, when the father was ill and wanted quiet.',
      ],
    },
  ],
  education: [
    {
      institution: 'Leopold Mozart (Father)',
      degree: 'Home Schooling',
      field: 'Keyboard, Violin and Touring',
      startDate: '1759',
      endDate: '1763',
      highlights: ['Learned the first pieces from his sister’s music book.'],
    },
  ],
  projects: [
    {
      name: 'A Musical Joke, K. 522',
      description: '1787. A piece that is wrong on purpose.',
      highlights: ['Harder to write than it sounds, and it sounds terrible.'],
    },
    {
      name: 'Starling',
      description: '1784. Bought a bird that sang a theme from his piano concerto.',
      highlights: ['Noted its one wrong note in the account book.'],
    },
  ],
  skills: [
    { name: 'Composition', level: 5, keywords: ['Operas', 'Symphonies', 'Concertos', 'Quartets'] },
    { name: 'Performance', level: 5, keywords: ['Piano', 'Violin', 'Sight-Reading'] },
    { name: 'Memory', level: 5, keywords: ['Allegri’s Miserere', 'Everything Else'] },
    { name: 'Budgeting', level: 1, keywords: ['Rent', 'Red Coats', 'Letters to Puchberg'] },
  ],
  awards: [
    { title: 'Order of the Golden Spur', awarder: 'Pope Clement XIV', date: '1770', description: 'Aged fourteen.' },
  ],
  languages: [
    { language: 'German', fluency: 'native' },
    { language: 'Italian', fluency: 'fluent' },
    { language: 'French', fluency: 'professional' },
  ],
  interests: [{ name: 'After Work', keywords: ['Billiards', 'Dancing', 'Masked Balls'] }],
};
