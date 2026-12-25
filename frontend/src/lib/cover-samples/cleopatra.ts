import type { CoverProfile } from './types.ts';

export const CLEOPATRA: CoverProfile = {
  fullName: 'Cleopatra VII',
  title: 'Head of State | Seldom Needs an Interpreter',
  email: 'cleopatra@example.com',
  location: 'Alexandria (sea view)',
  summary:
    'Head of state with two decades at the top of a family business founded in 305 BC. Speaks to most delegations in their own language. Strong in finance, shipping and arrivals that people talk about for two thousand years.',
  experience: [
    {
      company: 'Kingdom of Egypt',
      position: 'Queen (second term)',
      location: 'Alexandria',
      startDate: '47 BC',
      endDate: '30 BC',
      highlights: [
        'Rebuilt the budget of a country that had inherited heavy debts.',
        'Won back lost territory by negotiation, over dinner.',
        'Arrived for a meeting in Tarsus on a barge with purple sails; it opened well.',
        'Ran grain exports for a market that included Rome.',
      ],
    },
    {
      company: 'In Exile',
      position: 'Queen Between Positions',
      location: 'Syria',
      startDate: 'Early 48 BC',
      endDate: 'Late 48 BC',
      highlights: [
        'Raised an army while looking for the next opportunity.',
        'Reached Julius Caesar past palace security, by some accounts inside a bed sack.',
      ],
    },
    {
      company: 'Kingdom of Egypt',
      position: 'Queen, With a Co-Ruler Aged Ten',
      location: 'Alexandria',
      startDate: '51 BC',
      endDate: '48 BC',
      highlights: [
        'Took over at eighteen, in a year when the Nile flooded too little.',
        'Left the co-ruler’s portrait off the coins. The co-ruler’s advisers noticed.',
      ],
    },
  ],
  education: [
    {
      institution: 'Court of Alexandria',
      degree: 'Royal Tutors',
      field: 'Rhetoric, Philosophy and Relatives',
      startDate: '60s BC',
      endDate: '51 BC',
      highlights: ['Library card for the largest collection in the world.'],
    },
  ],
  projects: [
    {
      name: 'Small Change',
      description: '51–30 BC. Bronze coins with their value marked on them.',
      highlights: ['Shoppers could finally check the change.'],
    },
    {
      name: 'The Pearl Dinner',
      description: '30s BC. Bet Mark Antony that one meal could cost ten million sesterces.',
      highlights: ['Dissolved a pearl in vinegar and won, according to Pliny.'],
    },
  ],
  skills: [
    { name: 'Diplomacy', level: 5, keywords: ['Rome', 'Dinner', 'Entrances'] },
    { name: 'Finance', level: 5, keywords: ['Coinage', 'Grain', 'Taxes'] },
    { name: 'Naval Matters', level: 3, keywords: ['Shipbuilding', 'Purple Sails'] },
    { name: 'Brand', level: 5, keywords: ['Coins', 'Temples', 'One Name Is Enough'] },
  ],
  awards: [
    { title: 'Queen of Kings', awarder: 'Donations of Alexandria', date: '34 BC' },
  ],
  languages: [
    { language: 'Greek', fluency: 'native' },
    { language: 'Egyptian', fluency: 'fluent' },
    { language: 'Aramaic', fluency: 'professional' },
    { language: 'Hebrew', fluency: 'professional' },
    { language: 'Arabic', fluency: 'professional' },
  ],
  interests: [{ name: 'Free Time', keywords: ['River Cruises', 'Perfume', 'Pearls'] }],
};
