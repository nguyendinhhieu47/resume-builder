/** What a letter made on the dashboard says: who it is from, and a template to fill in. */

import type { CoverLetterContent } from '@/contracts/cover-letter.contract';
import type { CvContent } from '@/contracts/cv.contract';

import { createDefaultCoverLetterContent } from '../../../lib/workspace/seed-data.ts';

type Text =
  | 'templateRole' | 'templateCompany' | 'template1' | 'template2' | 'template3' | 'templateGreeting' | 'templateSignOff';

/** `t` from `workspace.coverLetter`. */
export function newLetterContent(
  person: Partial<CvContent['personalInfo']> | undefined,
  t: (text: Text, values?: Record<string, string>) => string,
  locale: string,
  today = new Date(),
): CoverLetterContent {
  const values = { role: person?.title || t('templateRole'), company: t('templateCompany') };
  return {
    ...createDefaultCoverLetterContent(person),
    date: today.toLocaleDateString(locale, { dateStyle: 'long' }),
    greeting: t('templateGreeting'),
    paragraphs: [t('template1', values), t('template2', values), t('template3', values)],
    signOff: t('templateSignOff'),
  };
}
