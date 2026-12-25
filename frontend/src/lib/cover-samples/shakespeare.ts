import type { CoverProfile } from './types.ts';

export const SHAKESPEARE: CoverProfile = {
  fullName: 'William Shakespeare',
  title: 'Playwright | Fluent in Words He Made Up',
  email: 'will@example.com',
  location: 'London and Stratford-upon-Avon',
  summary:
    'Writer with about 37 plays, 154 sonnets and several spellings of his own name. Comfortable with comedy, tragedy and whatever the King would like this week. Brevity is the soul of wit; see the following page.',
  experience: [
    {
      company: 'The King’s Men',
      position: 'Playwright, Actor and Shareholder',
      location: 'London',
      startDate: '1603',
      endDate: 'c. 1613',
      highlights: [
        'Wrote Macbeth for a new chief executive with Scottish roots and an interest in witches.',
        'Took part in a live effects test in 1613: one stage cannon, one thatched roof, no more Globe.',
        'Retired to the country with the same wife and a second-best bed.',
      ],
    },
    {
      company: 'The Lord Chamberlain’s Men',
      position: 'Playwright, Actor and Shareholder',
      location: 'London',
      startDate: '1594',
      endDate: '1603',
      highlights: [
        'Shipped Romeo and Juliet, Hamlet and Julius Caesar, at about two releases a year.',
        'Turned an indecisive prince into the longest role in the catalogue.',
        'Became part-owner of the Globe, a round venue with penny standing tickets.',
      ],
    },
    {
      company: 'Self-Employed',
      position: 'Poet',
      location: 'London',
      startDate: '1592',
      endDate: '1594',
      highlights: [
        'Moved to verse while the theatres were closed for plague.',
        'Published Venus and Adonis, a bestseller reprinted again and again.',
      ],
    },
  ],
  education: [
    {
      institution: 'Grammar School, Stratford-upon-Avon',
      degree: 'No Degree',
      field: 'Small Latin and Less Greek',
      startDate: 'c. 1571',
      endDate: 'c. 1578',
      highlights: ['Description of the languages supplied by a colleague, Ben Jonson.'],
    },
  ],
  projects: [
    {
      name: 'First Folio',
      description: '1623. Thirty-six plays collected by two colleagues.',
      highlights: ['Saved about half of them, Macbeth included, from never being printed.'],
    },
    {
      name: 'The Sonnets',
      description: '1609. A collection of 154 poems, dedicated to a “Mr. W. H.”',
      highlights: ['Mr. W. H. has not come forward.'],
    },
  ],
  skills: [
    { name: 'Writing', level: 5, keywords: ['Comedy', 'Tragedy', 'History', 'Sonnets'] },
    { name: 'Vocabulary', level: 5, keywords: ['Existing Words', 'New Words'] },
    { name: 'Metre', level: 5, keywords: ['Iambic Pentameter', 'Ten Syllables', 'Soliloquies'] },
    { name: 'Spelling', level: 1, keywords: ['Shakspere', 'Shakspeare', 'Willm'] },
  ],
  awards: [
    { title: 'Coat of Arms', awarder: 'College of Arms', date: '1596', description: 'Motto: “Not Without Right”.' },
  ],
  languages: [
    { language: 'English', fluency: 'native' },
    { language: 'Latin', fluency: 'intermediate' },
  ],
  interests: [{ name: 'Themes', keywords: ['Mistaken Identity', 'Ghosts', 'Twins', 'Letters That Arrive Late'] }],
};
