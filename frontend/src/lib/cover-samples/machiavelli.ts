import type { CoverProfile } from './types.ts';

export const MACHIAVELLI: CoverProfile = {
  fullName: 'Niccolò Machiavelli',
  title: 'Management Consultant | Feared, Ideally Also Loved',
  email: 'niccolo@example.com',
  location: 'Florence',
  summary:
    'Adviser to leaders who would rather not be quoted. Fourteen years in government, one sudden change of management and a book about what to do next. References available from princes, but consider why they are saying it.',
  experience: [
    {
      company: 'University of Florence',
      position: 'Historian on Commission',
      location: 'Florence',
      startDate: '1520',
      endDate: '1525',
      highlights: [
        'Wrote the history of Florence for the family that ran Florence.',
        'Solved the obvious difficulty by letting its opponents say the awkward parts in speeches.',
      ],
    },
    {
      company: 'Self-Employed',
      position: 'Author and Job Seeker',
      location: 'Sant’Andrea in Percussina',
      startDate: '1513',
      endDate: '1520',
      highlights: [
        'Wrote The Prince, a job application in twenty-six chapters.',
        'Dedicated it to the family that had dismissed him. No reply is on record.',
        'Moved into comedy with Mandragola, which was a hit.',
        'Dressed in court clothes every evening to read the ancients. Early remote work.',
      ],
    },
    {
      company: 'Republic of Florence',
      position: 'Second Chancellor',
      location: 'Florence',
      startDate: '1498',
      endDate: '1512',
      highlights: [
        'Represented Florence before kings, popes and Cesare Borgia, and took notes.',
        'Replaced hired soldiers with a citizen militia.',
        'Left after a change of ownership.',
      ],
    },
  ],
  education: [
    {
      institution: 'Florence',
      degree: 'Private Tutors',
      field: 'Latin, Rhetoric and Reading the Room',
      startDate: '1476',
      endDate: '1480s',
      highlights: ['Studied Livy from a copy for which his father had compiled the index.'],
    },
  ],
  projects: [
    {
      name: 'Moving the River Arno',
      description: '1503–1504. An attempt to leave Pisa without water, after an idea of Leonardo da Vinci.',
      highlights: ['The river did not cooperate.'],
    },
    {
      name: 'The Art of War',
      description: '1521. A dialogue on armies, printed in his lifetime.',
      highlights: ['Not to be confused with the earlier product of the same name.'],
    },
  ],
  skills: [
    { name: 'Leadership Advice', level: 5, keywords: ['Lions', 'Foxes', 'Timing'] },
    { name: 'Diplomacy', level: 5, keywords: ['France', 'Rome', 'Long Dispatches'] },
    { name: 'Analysis', level: 5, keywords: ['Power', 'Fortune', 'Ancient Rome'] },
    { name: 'Tact', level: 2, keywords: ['Chapter 17', 'Chapter 18'] },
  ],
  awards: [
    { title: 'Became an Adjective', awarder: 'Most European Languages', date: '16th century', description: 'Not the one he would have picked.' },
  ],
  languages: [
    { language: 'Italian', fluency: 'native' },
    { language: 'Latin', fluency: 'fluent' },
  ],
  interests: [{ name: 'Country Life', keywords: ['Catching Thrushes', 'Cards at the Inn', 'Plays'] }],
};
