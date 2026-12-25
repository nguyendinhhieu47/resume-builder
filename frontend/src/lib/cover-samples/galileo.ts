import type { CoverProfile } from './types.ts';

export const GALILEO: CoverProfile = {
  fullName: 'Galileo Galilei',
  title: 'Astronomer | Working From Home Since 1633',
  email: 'galileo@example.com',
  location: 'Arcetri, near Florence (will not be travelling)',
  summary:
    'Data-driven astronomer with excellent eyesight and mixed performance reviews. Left the last role after a disagreement about what revolves around what. Happy to repeat any experiment, and to be proved right later.',
  experience: [
    {
      company: 'Home Office',
      position: 'Author, Two New Sciences',
      location: 'Arcetri',
      startDate: '1633',
      endDate: '1642',
      highlights: [
        'Founded the study of motion and materials without leaving the property.',
        'Published in Holland in 1638, as local publishers were not available.',
        'Attended all meetings by letter.',
      ],
    },
    {
      company: 'Grand Duke of Tuscany',
      position: 'Chief Mathematician and Philosopher',
      location: 'Florence',
      startDate: '1610',
      endDate: '1633',
      highlights: [
        'Won the job by naming four moons after the employer’s family.',
        'Asked for “Philosopher” in the title, and got it.',
        'Wrote a Dialogue in which the side favoured by senior management did not do well.',
      ],
    },
    {
      company: 'University of Padua',
      position: 'Professor of Mathematics',
      location: 'Padua',
      startDate: '1592',
      endDate: '1610',
      highlights: [
        'Improved a new Dutch gadget into a telescope with twenty times zoom.',
        'Found mountains on the Moon, moons at Jupiter and stars nobody had counted.',
        'Took lodgers and sold instruments to top up the salary.',
      ],
    },
  ],
  education: [
    {
      institution: 'University of Pisa',
      degree: 'Not Completed',
      field: 'Medicine, Then Everything That Was Not Medicine',
      startDate: '1580',
      endDate: '1585',
      highlights: ['Returned four years later as the lecturer.'],
    },
  ],
  projects: [
    {
      name: 'The Size of Dante’s Inferno',
      description: '1588. Two lectures that worked out its measurements with geometry.',
      highlights: ['Helped to win a teaching post in Pisa.'],
    },
    {
      name: 'Pendulum Clock',
      description: '1641. Designed from home, with his son Vincenzo.',
      highlights: ['On time in theory.'],
    },
  ],
  skills: [
    { name: 'Observation', level: 5, keywords: ['Jupiter', 'Venus', 'Sunspots', 'The Moon'] },
    { name: 'Experiments', level: 5, keywords: ['Inclined Planes', 'Pendulums', 'Falling Objects'] },
    { name: 'Instruments', level: 5, keywords: ['Telescopes', 'Lenses', 'Military Compass'] },
    { name: 'Agreeing With Management', level: 1, keywords: ['In Writing Only'] },
  ],
  awards: [
    { title: 'Member', awarder: 'Accademia dei Lincei', date: '1611', description: 'The academy of the sharp-eyed.' },
  ],
  languages: [
    { language: 'Italian', fluency: 'native' },
    { language: 'Latin', fluency: 'fluent' },
  ],
  interests: [{ name: 'Evenings', keywords: ['The Lute', 'Wine', 'Clear Skies'] }],
};
