import type { CoverProfile } from './types.ts';

export const EIFFEL: CoverProfile = {
  fullName: 'Gustave Eiffel',
  title: 'Engineer | Temporary Structures Since 1889',
  email: 'eiffel@example.com',
  location: 'Paris (top floor)',
  summary:
    'Structural engineer working in iron, air and public criticism. Delivers on time, then finds a reason for the client to keep it. One temporary tower still standing well past its permit.',
  experience: [
    {
      company: 'World’s Fair, Paris',
      position: 'Contractor, 300-Metre Tower',
      location: 'Champ de Mars',
      startDate: '1887',
      endDate: '1889',
      highlights: [
        'Built the tallest structure in the world in just over two years, from about 18,000 parts.',
        'Received a permit for twenty years and a protest letter from artists.',
        'Made the tower useful for radio, so that nobody could take it down.',
      ],
    },
    {
      company: 'Garabit Viaduct',
      position: 'Contractor',
      location: 'Cantal',
      startDate: '1882',
      endDate: '1884',
      highlights: [
        'Carried a railway across a deep valley on one arch of 165 metres.',
        'Left the wind something to pass through.',
      ],
    },
    {
      company: 'Statue of Liberty',
      position: 'Engineer, Internal Frame',
      location: 'Paris, for delivery to New York',
      startDate: '1881',
      endDate: '1884',
      highlights: [
        'Supplied the skeleton; the sculptor got the credit for the face.',
        'Prepared the product for flat-pack shipping, in more than 200 crates.',
      ],
    },
    {
      company: 'Maria Pia Bridge',
      position: 'Contractor',
      location: 'Porto',
      startDate: '1876',
      endDate: '1877',
      highlights: ['Set a world record for an arch bridge with a span of 160 metres.'],
    },
  ],
  education: [
    {
      institution: 'École Centrale, Paris',
      degree: 'Engineering Diploma',
      field: 'Chemistry, Which Did Not Work Out',
      startDate: '1852',
      endDate: '1855',
      highlights: [],
    },
  ],
  projects: [
    {
      name: 'Wind Tunnel',
      description: '1909. A laboratory at the foot of the tower, later moved across Paris.',
      highlights: ['Tested early aeroplanes; still in use.'],
    },
    {
      name: 'Bridges in a Box',
      description: '1880s. Portable bridges in standard parts, bolted together without experts.',
      highlights: ['Shipped as far as Indochina.'],
    },
  ],
  skills: [
    { name: 'Iron', level: 5, keywords: ['Arches', 'Lattices', 'Rivets (2.5 Million)'] },
    { name: 'Wind', level: 5, keywords: ['Loads', 'Wind Tunnel', 'Hats'] },
    { name: 'Project Management', level: 5, keywords: ['Prefabrication', 'Schedules', 'Site Safety'] },
    { name: 'Art Criticism', level: 2, keywords: ['Receiving It'] },
  ],
  awards: [
    { title: 'Legion of Honour', awarder: 'French Republic', date: '1889', description: 'Presented at the top, after the stairs.' },
  ],
  languages: [{ language: 'French', fluency: 'native' }],
  interests: [{ name: 'At the Top', keywords: ['A Private Flat', 'Weather Station', 'Dropping Things for Science'] }],
};
