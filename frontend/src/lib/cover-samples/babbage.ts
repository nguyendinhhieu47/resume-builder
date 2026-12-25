import type { CoverProfile } from './types.ts';

export const BABBAGE: CoverProfile = {
  fullName: 'Charles Babbage',
  title: 'Hardware Founder | Prototype Almost Ready Since 1822',
  email: 'babbage@example.com',
  location: 'Dorset Street, London (please, no organ music)',
  summary:
    'Hardware founder with two computers designed and none delivered. Raised £17,000 of public money and turned it into the finest cogwheels in England. Now focused on version two, which makes version one obsolete.',
  experience: [
    {
      company: 'Analytical Engine',
      position: 'Founder and Chief Architect',
      location: 'London',
      startDate: '1834',
      endDate: null,
      highlights: [
        'Separated the “mill” from the “store”, or the processor from the memory, a century early.',
        'Chose punched cards for input after studying a loom.',
        'Improved the design so often that nobody was able to build it.',
      ],
    },
    {
      company: 'Difference Engine',
      position: 'Founder',
      location: 'London',
      startDate: '1822',
      endDate: '1842',
      highlights: [
        'Set out to remove human error from printed tables, starting with other people’s.',
        'Spent £17,000 of government funding, about ten times the first estimate.',
        'Parted ways with the engineer, his tools and, in 1842, the investor.',
      ],
    },
    {
      company: 'University of Cambridge',
      position: 'Lucasian Professor of Mathematics',
      location: 'Cambridge (remote)',
      startDate: '1828',
      endDate: '1839',
      highlights: [
        'Held Newton’s chair for eleven years without giving a lecture.',
        'Received no complaints from students.',
      ],
    },
    {
      company: 'Streets of Marylebone',
      position: 'Noise Reduction Lead',
      location: 'London',
      startDate: '1850s',
      endDate: '1864',
      highlights: [
        'Published “Observations on Street Nuisances” and put the loss at 25% of working power.',
        'Paid organ-grinders to leave, which brought more organ-grinders.',
      ],
    },
  ],
  education: [
    {
      institution: 'Peterhouse, Cambridge',
      degree: 'Bachelor of Arts',
      field: 'Mathematics',
      startDate: '1810',
      endDate: '1814',
      highlights: ['Co-founded the Analytical Society, as the lecturers were behind on calculus.'],
    },
  ],
  projects: [
    {
      name: 'Difference Engine No. 2',
      description: '1847–1849. Simpler, lighter and also not built.',
      highlights: ['Assembled from the drawings by the Science Museum, London, in 1991.', 'It works.'],
    },
  ],
  skills: [
    { name: 'Hardware Design', level: 5, keywords: ['Brass', 'Cogwheels', 'Steam', 'Carry Mechanism'] },
    { name: 'Architecture', level: 5, keywords: ['Mill', 'Store', 'Punched Cards'] },
    { name: 'Fundraising', level: 4, keywords: ['Treasury', 'Prime Ministers'] },
    { name: 'Shipping', level: 1, keywords: ['Next Year'] },
  ],
  awards: [
    { title: 'Gold Medal', awarder: 'Astronomical Society of London', date: '1824', description: 'For inventing the engine. Finishing it was not a condition.' },
  ],
  languages: [{ language: 'English', fluency: 'native' }],
  interests: [{ name: 'Quiet', keywords: ['Silence', 'Closed Windows'] }],
};
