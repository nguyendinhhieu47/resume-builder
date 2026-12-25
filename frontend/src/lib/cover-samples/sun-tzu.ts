import type { CoverProfile } from './types.ts';

export const SUN_TZU: CoverProfile = {
  fullName: 'Sun Tzu',
  title: 'Strategy Consultant | Best Battles Never Fought',
  email: 'suntzu@example.com',
  location: 'State of Wu',
  summary:
    'Strategy consultant who measures success by the number of battles that did not happen. Short sentences. Long contracts. Thirteen chapters, no slides, still quoted in meetings that could have been avoided.',
  experience: [
    {
      company: 'The Art of War',
      position: 'Author',
      location: 'Bamboo strips',
      startDate: '5th century BC',
      endDate: null,
      highlights: [
        'Put a whole consulting practice into thirteen chapters.',
        'Advised readers to know the enemy and themselves; most stop halfway.',
        'Reached audiences outside the target group, among them football coaches and sales teams.',
      ],
    },
    {
      company: 'King Helü of Wu',
      position: 'General (by tradition)',
      location: 'Wu',
      startDate: 'c. 512 BC',
      endDate: 'c. 506 BC',
      highlights: [
        'Got the job on the strength of a writing sample.',
        'Advised on the campaign against Chu, a much larger competitor.',
        'Kept wars short, as no country has ever profited from a long one.',
      ],
    },
    {
      company: 'Independent Practice',
      position: 'Consultant',
      location: 'Qi',
      startDate: 'Before that',
      endDate: 'c. 512 BC',
      highlights: [
        'Won every engagement by choosing which ones to accept.',
        'Appeared weak when strong and unavailable when invited to workshops.',
      ],
    },
  ],
  education: [
    {
      institution: 'State of Qi',
      degree: 'Family Tradition',
      field: 'Terrain, Weather and Other People’s Mistakes',
      startDate: 'c. 544 BC',
      endDate: 'c. 520 BC',
      highlights: ['Records are thin. This is deliberate.'],
    },
  ],
  projects: [
    {
      name: 'Terrain Review',
      description: 'Chapter 10. Six kinds of ground, with advice for each.',
      highlights: ['Advice for the sixth kind: go somewhere else.'],
    },
    {
      name: 'Spy Programme',
      description: 'Chapter 13. Five kinds of agents, all working at once.',
      highlights: ['No further details can be shared.'],
    },
  ],
  skills: [
    { name: 'Strategy', level: 5, keywords: ['Winning First', 'Fighting Later', 'Not Fighting'] },
    { name: 'Research', level: 5, keywords: ['Know the Enemy', 'Know Yourself', 'Spies'] },
    { name: 'Logistics', level: 5, keywords: ['Grain', 'Distance', 'The Enemy’s Grain'] },
    { name: 'Nature', level: 4, keywords: ['Water', 'Fire', 'High Ground'] },
    { name: 'Small Talk', level: 1, keywords: ['Silence'] },
  ],
  awards: [
    { title: 'First of the Seven Military Classics', awarder: 'Song Dynasty', date: '1080', description: 'Recognition took about 1,500 years.' },
  ],
  languages: [{ language: 'Classical Chinese', fluency: 'native' }],
  interests: [{ name: 'Outdoors', keywords: ['Hills', 'Rivers', 'Leaving Early'] }],
};
