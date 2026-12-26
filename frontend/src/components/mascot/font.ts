import { Patrick_Hand } from 'next/font/google';

/**
 * The mascot's handwriting. It has Vietnamese but no Chinese, Japanese or Korean, which fall to
 * the font of the site. Not preloaded: most visits to a page that can show the mascot do not.
 */
export const doodleFont = Patrick_Hand({
  weight: '400',
  subsets: ['latin', 'latin-ext', 'vietnamese'],
  display: 'swap',
  preload: false,
  variable: '--font-doodle',
});
