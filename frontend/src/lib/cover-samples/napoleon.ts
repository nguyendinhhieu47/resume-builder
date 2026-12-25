import type { CoverProfile } from './types.ts';

export const NAPOLEON: CoverProfile = {
  fullName: 'Napoleon Bonaparte',
  title: 'Emperor | Open to Relocation, Except Islands',
  email: 'napoleon@example.com',
  location: 'Paris',
  summary:
    'Senior leader with full responsibility for France and, at peak, much of its neighbourhood. Promoted from second lieutenant to Emperor in nineteen years. Hands-on style, with one hand usually in the waistcoat. Reason for leaving: Waterloo.',
  experience: [
    {
      company: 'French Empire',
      position: 'Emperor (returning employee)',
      location: 'Paris',
      startDate: 'March 1815',
      endDate: 'June 1815',
      highlights: [
        'Re-hired without an interview after a walk from the south coast to Paris.',
        'Completed the trial period of about a hundred days; the contract was not extended.',
      ],
    },
    {
      company: 'Principality of Elba',
      position: 'Sovereign (career break)',
      location: 'Elba',
      startDate: 'May 1814',
      endDate: 'February 1815',
      highlights: [
        'Improved roads, mines and farming on a much smaller territory in ten months.',
        'Left without serving notice.',
      ],
    },
    {
      company: 'French Empire',
      position: 'Emperor',
      location: 'Paris',
      startDate: '1804',
      endDate: '1814',
      highlights: [
        'Took a personal role in onboarding by placing the crown on his own head.',
        'Expanded into most of Europe; Russia taught us about seasonality.',
      ],
    },
    {
      company: 'French Republic',
      position: 'First Consul',
      location: 'Paris',
      startDate: '1799',
      endDate: '1804',
      highlights: [
        'Merged a patchwork of regional laws into one Civil Code, still in use.',
        'Reduced the leadership team from three consuls to, in practice, one.',
      ],
    },
  ],
  education: [
    {
      institution: 'École Militaire, Paris',
      degree: 'Officer Training',
      field: 'Artillery',
      startDate: '1784',
      endDate: '1785',
      highlights: ['Finished the two-year course in one. Ranked 42nd of 58.'],
    },
  ],
  projects: [
    {
      name: 'Expedition to Egypt',
      description: '1798–1801. A military campaign with more than 150 scholars on board.',
      highlights: ['Found the Rosetta Stone. It is currently with a competitor in London.'],
    },
    {
      name: 'Food in Jars',
      description: '1810. A government prize of 12,000 francs went to Nicolas Appert for preserved food.',
      highlights: ['Tins came next; the tin opener, some decades later.'],
    },
  ],
  skills: [
    { name: 'Leadership', level: 5, keywords: ['Armies', 'Ministries', 'Brothers and Sisters'] },
    { name: 'Strategy', level: 5, keywords: ['Austerlitz', 'Speed', 'Artillery'] },
    { name: 'Law and Administration', level: 5, keywords: ['Civil Code', 'Prefects', 'Lycées'] },
    { name: 'Winter Logistics', level: 1, keywords: ['Lessons Learned'] },
  ],
  awards: [
    { title: 'Legion of Honour', awarder: 'Founded by the Candidate', date: '1802', description: 'Also a holder.' },
  ],
  languages: [
    { language: 'Corsican', fluency: 'native' },
    { language: 'French', fluency: 'fluent' },
  ],
  interests: [{ name: 'Leisure', keywords: ['Maps', 'Short Lunches', 'Not Sailing'] }],
};
