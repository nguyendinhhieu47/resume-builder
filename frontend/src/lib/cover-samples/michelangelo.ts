import type { CoverProfile } from './types.ts';

export const MICHELANGELO: CoverProfile = {
  fullName: 'Michelangelo Buonarroti',
  title: 'Sculptor | Ceilings on Request',
  email: 'michelangelo@example.com',
  location: 'Rome and Florence',
  summary:
    'Sculptor. The ceiling was not my idea. Works alone, sleeps in his boots and removes everything that is not the statue. Painting, architecture and poetry are available if a pope insists, and one usually does.',
  experience: [
    {
      company: 'St Peter’s Basilica',
      position: 'Chief Architect',
      location: 'Rome',
      startDate: '1546',
      endDate: '1564',
      highlights: [
        'Took over at 71 a building site older than most of the staff.',
        'Simplified the plan and designed the dome.',
      ],
    },
    {
      company: 'Pope Julius II',
      position: 'Painter (under protest)',
      location: 'Sistine Chapel, Rome',
      startDate: '1508',
      endDate: '1512',
      highlights: [
        'Told the client that painting was not his trade. Got the ceiling anyway.',
        'Asked for twelve apostles; delivered more than 300 figures.',
        'Recorded the working conditions in a poem that ends: “I am no painter”.',
      ],
    },
    {
      company: 'Florence Cathedral Works',
      position: 'Sculptor, David',
      location: 'Florence',
      startDate: '1501',
      endDate: '1504',
      highlights: [
        'Finished a project that others had abandoned, from the same block of marble.',
        'Delivered at over five metres; a committee, Leonardo included, met about where to put it.',
      ],
    },
    {
      company: 'French Cardinal in Rome',
      position: 'Sculptor, Pietà',
      location: 'Rome',
      startDate: '1498',
      endDate: '1499',
      highlights: ['Signed the work, the only time, after hearing it credited to somebody else.'],
    },
  ],
  education: [
    {
      institution: 'Workshop of Domenico Ghirlandaio',
      degree: 'Apprenticeship',
      field: 'Painting, of All Things',
      startDate: '1488',
      endDate: '1489',
      highlights: ['Left early for the sculpture garden of Lorenzo de’ Medici.'],
    },
  ],
  projects: [
    {
      name: 'Sleeping Cupid',
      description: '1496. A new statue, sold in Rome as an antique.',
      highlights: ['The buyer found out, and the artist was invited to Rome.'],
    },
    {
      name: 'Snowman',
      description: '1494. Commissioned by Piero de’ Medici after a heavy snowfall.',
      highlights: ['Not preserved.'],
    },
  ],
  skills: [
    { name: 'Sculpture', level: 5, keywords: ['Carrara Marble', 'Veins', 'Drapery'] },
    { name: 'Painting', level: 5, keywords: ['Fresco', 'Ceilings', 'Reluctance'] },
    { name: 'Architecture', level: 5, keywords: ['Domes', 'Staircases', 'Libraries'] },
    { name: 'Small Talk With Popes', level: 2, keywords: ['Julius II', 'Leo X', 'Paul III'] },
  ],
  awards: [
    { title: '“The Divine One”', awarder: 'Contemporaries', date: '16th century', description: 'Il Divino. Not self-reported.' },
  ],
  languages: [{ language: 'Italian', fluency: 'native' }],
  interests: [{ name: 'Rest', keywords: ['Sonnets', 'Visiting Quarries', 'Complaining by Letter'] }],
};
