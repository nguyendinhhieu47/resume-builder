import type { CoverProfile } from './types.ts';

export const NEWTON: CoverProfile = {
  fullName: 'Isaac Newton',
  title: 'Mathematician | Remote During the Plague',
  email: 'newton@example.com',
  location: 'Cambridge and Lincolnshire',
  summary:
    'Independent researcher who does his best work from home. Used one lockdown to lay the foundations of calculus, optics and gravity. Stands on the shoulders of giants; prefers not to share an office with them.',
  experience: [
    {
      company: 'Royal Mint',
      position: 'Warden, Later Master',
      location: 'Tower of London',
      startDate: '1696',
      endDate: '1727',
      highlights: [
        'Took a post meant to be ceremonial and, to general surprise, turned up.',
        'Oversaw the replacement of the nation’s silver coins.',
        'Investigated counterfeiters in person, with the methods of a physicist and the mood of one.',
      ],
    },
    {
      company: 'Principia',
      position: 'Author',
      location: 'Cambridge',
      startDate: '1684',
      endDate: '1687',
      highlights: [
        'Explained the Moon, the tides and falling objects with a single law.',
        'Published after a friend, Edmond Halley, asked one question and paid the printer.',
      ],
    },
    {
      company: 'University of Cambridge',
      position: 'Lucasian Professor of Mathematics',
      location: 'Cambridge',
      startDate: '1669',
      endDate: '1702',
      highlights: [
        'Lectured on light and colour to a select audience, sometimes very select.',
        'Built a reflecting telescope about 15 cm long, mirror and tools included.',
      ],
    },
    {
      company: 'Family Farm',
      position: 'Researcher, Working From Home',
      location: 'Woolsthorpe',
      startDate: '1665',
      endDate: '1667',
      highlights: [
        'Began calculus, split white light and thought about gravity while the office was closed for plague.',
        'Mentioned the calculus to colleagues some decades later.',
        'Workplace equipment: one apple tree.',
      ],
    },
  ],
  education: [
    {
      institution: 'Trinity College, Cambridge',
      degree: 'Bachelor of Arts',
      field: 'Set Texts by Day, Own Questions by Night',
      startDate: '1661',
      endDate: '1665',
      highlights: ['Paid his way as a sizar, waiting on richer students.'],
    },
  ],
  projects: [
    {
      name: 'Opticks',
      description: '1704. Showed that white light is a mixture of colours.',
      highlights: ['Published some thirty years after the experiments, to avoid comments.'],
    },
    {
      name: 'User Testing',
      description: '1660s. Pressed a blunt needle beside his own eye to study colour.',
      highlights: ['Sample size: one. Nobody has asked to repeat it.'],
    },
  ],
  skills: [
    { name: 'Mathematics', level: 5, keywords: ['Fluxions', 'Series', 'Inventing What Is Missing'] },
    { name: 'Physics', level: 5, keywords: ['Motion', 'Gravity', 'Tides'] },
    { name: 'Optics', level: 5, keywords: ['Prisms', 'Telescopes'] },
    { name: 'Teamwork', level: 1, keywords: ['Hooke', 'Leibniz'] },
  ],
  awards: [
    { title: 'President', awarder: 'Royal Society', date: '1703', description: 'Re-elected every year until 1727.' },
    { title: 'Knighthood', awarder: 'Queen Anne', date: '1705' },
  ],
  languages: [
    { language: 'English', fluency: 'native' },
    { language: 'Latin', fluency: 'fluent' },
  ],
  interests: [{ name: 'Side Projects', keywords: ['Alchemy', 'Ancient Chronology', 'Being Right First'] }],
};
