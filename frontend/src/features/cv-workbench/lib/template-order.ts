import type { CvTemplate } from './templates.ts';

/**
 * Templates an ATS reads well come first and the photo group comes last, wherever templates are
 * listed. Inside a group the given order stays.
 */
export function atsFirst<T extends Pick<CvTemplate, 'atsSafe' | 'category'>>(templates: readonly T[]): T[] {
  const rank = ({ atsSafe, category }: T) => (category === 'photo' ? 2 : 0) + (atsSafe ? 0 : 1);
  return [...templates].sort((a, b) => rank(a) - rank(b));
}
