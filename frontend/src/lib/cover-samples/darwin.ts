import type { CoverProfile } from './types.ts';

export const DARWIN: CoverProfile = {
  fullName: 'Charles Darwin',
  title: 'Naturalist | Five-Year Unpaid Internship at Sea',
  email: 'darwin@example.com',
  location: 'Down House, Kent',
  summary:
    'Career changer: left medicine, trained for the Church, then accepted an unpaid placement on a ship. Adapts to new environments, slowly. Careful with big announcements, which are checked for about twenty years before release.',
  experience: [
    {
      company: 'On the Origin of Species',
      position: 'Author',
      location: 'London and Kent',
      startDate: '1838',
      endDate: '1859',
      highlights: [
        'Sat on the idea of natural selection for some twenty years, to be sure.',
        'Moved to publication at once when Alfred Russel Wallace posted the same idea.',
        'First print run taken up by booksellers on the first day.',
      ],
    },
    {
      company: 'Barnacles',
      position: 'Researcher',
      location: 'Kent',
      startDate: '1846',
      endDate: '1854',
      highlights: [
        'Planned a short paper; delivered four volumes in eight years.',
        'Wrote to a friend that he hated a barnacle as no man ever did before.',
      ],
    },
    {
      company: 'HMS Beagle',
      position: 'Naturalist (unpaid)',
      location: 'At sea',
      startDate: '1831',
      endDate: '1836',
      highlights: [
        'Joined for two years, came home after nearly five.',
        'Collected thousands of specimens while seasick for most of the crossings.',
        'Rode on a giant tortoise in the Galápagos and found it hard to keep his balance.',
      ],
    },
  ],
  education: [
    {
      institution: 'Christ’s College, Cambridge',
      degree: 'Bachelor of Arts',
      field: 'Ordinary Degree, Extraordinary Beetles',
      startDate: '1828',
      endDate: '1831',
      highlights: ['Once put a beetle in his mouth to free a hand for a third one.'],
    },
    {
      institution: 'University of Edinburgh',
      degree: 'Not Completed',
      field: 'Medicine',
      startDate: '1825',
      endDate: '1827',
      highlights: ['Left after discovering what surgery looks like.'],
    },
  ],
  projects: [
    {
      name: 'Orchid and Moth',
      description: '1862. Predicted a moth with a 30 cm tongue from the shape of a flower.',
      highlights: ['The moth was described in 1903.'],
    },
    {
      name: 'Earthworms',
      description: '1881. Played the piano and the bassoon to worms to test their hearing.',
      highlights: ['They have none. The book sold thousands of copies.'],
    },
  ],
  skills: [
    { name: 'Observation', level: 5, keywords: ['Finches', 'Tortoises', 'Worms', 'Own Children'] },
    { name: 'Research', level: 5, keywords: ['Specimens', 'Breeding Pigeons', 'Notebooks'] },
    { name: 'Correspondence', level: 5, keywords: ['Experts', 'Gardeners', 'Pigeon Clubs'] },
    { name: 'Life at Sea', level: 1, keywords: ['Raisins', 'Lying Down'] },
  ],
  awards: [
    { title: 'Royal Medal', awarder: 'Royal Society', date: '1853', description: 'Partly for the barnacles.' },
    { title: 'Copley Medal', awarder: 'Royal Society', date: '1864' },
  ],
  languages: [{ language: 'English', fluency: 'native' }],
  interests: [{ name: 'Decision Making', keywords: ['A Written List: Marry / Not Marry (1838)', 'Backgammon Scores'] }],
};
