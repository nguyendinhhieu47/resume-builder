import type { CoverProfile } from './types.ts';

export const ADA: CoverProfile = {
  fullName: 'Ada Lovelace',
  title: 'Programmer | Awaiting First Computer',
  email: 'ada@example.com',
  location: 'London',
  summary:
    'Programmer with a published program and no machine to run it on. Zero bugs reported in production, as there is no production. Convinced that computers will one day handle more than numbers, music included.',
  experience: [
    {
      company: 'Analytical Engine (with Charles Babbage)',
      position: 'Programmer and Technical Writer',
      location: 'London',
      startDate: '1842',
      endDate: '1843',
      highlights: [
        'Wrote the plan for computing Bernoulli numbers on an engine that did not exist yet.',
        'Specified loops, variables and an execution order, with no way to press Run.',
        'Found and corrected a mistake of the lead engineer before launch, in writing.',
        'Launch date: to be announced.',
      ],
    },
    {
      company: 'Taylor’s Scientific Memoirs',
      position: 'Translator, French to English',
      location: 'London',
      startDate: '1842',
      endDate: '1843',
      highlights: [
        'Asked to translate one article; added notes about three times its length.',
        'Signed the work “A.A.L.” so that readers could judge the code and not the coder.',
      ],
    },
    {
      company: 'Self-Employed',
      position: 'Flight Researcher',
      location: 'Kent',
      startDate: 'February 1828',
      endDate: 'April 1828',
      highlights: [
        'Designed a flying machine at the age of twelve after a study of the wings of birds.',
        'Planned a book on the findings under the title “Flyology”.',
      ],
    },
  ],
  education: [
    {
      institution: 'Augustus De Morgan, by Post',
      degree: 'Correspondence Course',
      field: 'Calculus and Asking Difficult Questions',
      startDate: '1840',
      endDate: '1841',
      highlights: ['Distance learning, delivered by the Royal Mail.'],
    },
    {
      institution: 'Mary Somerville and Private Tutors',
      degree: 'Home Schooling',
      field: 'Mathematics, Chosen to Prevent Poetry',
      startDate: '1820s',
      endDate: '1835',
      highlights: [],
    },
  ],
  projects: [
    {
      name: 'Computer Music',
      description: '1843. Proposal: let the engine compose, once somebody builds it.',
      highlights: ['Idea picked up by the industry about a century later.'],
    },
    {
      name: 'A Mathematical Approach to Horse Racing',
      description: '1840s. Applied modelling with live data.',
      highlights: ['Results were not published.'],
    },
  ],
  skills: [
    { name: 'Programming', level: 5, keywords: ['Loops', 'Variables', 'Punched Cards', 'Patience'] },
    { name: 'Mathematics', level: 5, keywords: ['Bernoulli Numbers', 'Calculus', 'Finite Differences'] },
    { name: 'Technical Writing', level: 5, keywords: ['Notes A to G', 'Longer Than the Original'] },
    { name: 'Vision', level: 5, keywords: ['Computer Music', 'Symbols, Not Only Numbers'] },
    { name: 'Debugging', level: 4, keywords: ['By Reading', 'By Letter'] },
  ],
  awards: [
    { title: '“Enchantress of Number”', awarder: 'Charles Babbage', date: '1843', description: 'Peer review from the hardware team.' },
  ],
  languages: [
    { language: 'English', fluency: 'native' },
    { language: 'French', fluency: 'fluent' },
  ],
  interests: [{ name: 'Outside Work', keywords: ['The Harp', 'Horses', 'Poetical Science'] }],
};
