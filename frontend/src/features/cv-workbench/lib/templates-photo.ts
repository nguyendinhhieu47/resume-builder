/**
 * Catalog entries of the photo templates. Display text is localised through
 * `common.photoTemplates.<id>` (see `template-display.ts`); the English text here is the fallback
 * used for search and for code that reads the catalog directly.
 */

import type { CvTemplate } from './templates.ts';

/** Feature bullets shown in the template inspector, localised as `common.photoTemplates.features.<key>`. */
export const PHOTO_FEATURE_KEYS = [
  'fullSidebar',
  'photo',
  'iconContacts',
  'objective',
  'atsFriendly',
  'timeline',
  'serif',
  'colorChange',
] as const;

export type PhotoFeatureKey = (typeof PHOTO_FEATURE_KEYS)[number];

type PhotoEntry = Pick<
  CvTemplate,
  'id' | 'name' | 'subtitle' | 'industry' | 'industryLabel' | 'description' | 'bestFor' | 'fontFamily' | 'columns' | 'atsSafe' | 'themeColor'
> & { featureKeys: PhotoFeatureKey[]; tags: string[] };

function entry(e: PhotoEntry): CvTemplate {
  return {
    ...e,
    category: 'photo',
    categoryLabel: 'Photo & colour',
    collection: 'photo',
    fontName: e.fontFamily === 'serif' ? 'Liberation Serif / Times' : 'Liberation Sans / Arial',
    recommended: false,
    badge: e.atsSafe ? 'ATS Friendly' : 'Photo CV',
    imageUrl: `/templates/previews/${e.id}.webp`,
  };
}

export const PHOTO_TEMPLATES: CvTemplate[] = [
  entry({
    id: 'photo-sage',
    name: 'Sage',
    subtitle: 'Moss-green sidebar with photo and pill headings',
    industry: 'creative',
    industryLabel: 'Marketing & Content',
    description: 'Full-height moss-green sidebar with a lighter photo block, contact rows with icons and pill section headings.',
    bestFor: 'Marketing, content, communications',
    fontFamily: 'sans',
    columns: 2,
    atsSafe: false,
    themeColor: '#3f4a42',
    featureKeys: ['fullSidebar', 'photo', 'iconContacts', 'objective', 'colorChange'],
    tags: ['Photo', '2-Column', 'Colour sidebar'],
  }),
  entry({
    id: 'photo-navy',
    name: 'Navy',
    subtitle: 'Dark navy sidebar with skill bars',
    industry: 'engineering',
    industryLabel: 'IT & Operations',
    description: 'Dark navy sidebar holding photo, objective and skill bars; main headings marked with a round badge.',
    bestFor: 'IT support, operations, administration',
    fontFamily: 'sans',
    columns: 2,
    atsSafe: false,
    themeColor: '#1e2f45',
    featureKeys: ['fullSidebar', 'photo', 'iconContacts', 'objective', 'colorChange'],
    tags: ['Photo', '2-Column', 'Skill bars'],
  }),
  entry({
    id: 'photo-elegant',
    name: 'Elegant',
    subtitle: 'White, airy two columns with a fine divider',
    industry: 'executive',
    industryLabel: 'Sales & Business',
    description: 'White page with a round photo, a thin accent divider between columns and hairline rules between sections.',
    bestFor: 'Sales, customer relations, office roles',
    fontFamily: 'sans',
    columns: 2,
    atsSafe: false,
    themeColor: '#6d9cc0',
    featureKeys: ['photo', 'iconContacts', 'objective', 'colorChange'],
    tags: ['Photo', '2-Column', 'Fine divider'],
  }),
  entry({
    id: 'photo-single',
    name: 'Single column with photo',
    subtitle: 'One column, photo and a single contact line',
    industry: 'finance',
    industryLabel: 'Accounting & Finance',
    description: 'One-column layout with a photo, accent name and one contact line including date of birth.',
    bestFor: 'Accounting, finance, administration',
    fontFamily: 'sans',
    columns: 1,
    atsSafe: true,
    themeColor: '#9b4d3a',
    featureKeys: ['atsFriendly', 'photo', 'iconContacts', 'objective', 'colorChange'],
    tags: ['ATS friendly', 'Photo', '1-Column'],
  }),
  entry({
    id: 'photo-burgundy',
    name: 'Burgundy',
    subtitle: 'Serif type with a right-hand burgundy sidebar',
    industry: 'finance',
    industryLabel: 'Accounting & Finance',
    description: 'Burgundy sidebar on the right, rounded photo, serif name and headings with a double rule under the header.',
    bestFor: 'Accounting, auditing, legal, banking',
    fontFamily: 'serif',
    columns: 2,
    atsSafe: false,
    themeColor: '#6e1f2b',
    featureKeys: ['fullSidebar', 'photo', 'serif', 'iconContacts', 'colorChange'],
    tags: ['Photo', '2-Column', 'Serif'],
  }),
  entry({
    id: 'photo-timeline',
    name: 'Timeline',
    subtitle: 'One column with an experience timeline',
    industry: 'creative',
    industryLabel: 'Marketing & Content',
    description: 'One column with a photo header; work experience on a vertical timeline with dots.',
    bestFor: 'Marketing, project coordination, events',
    fontFamily: 'sans',
    columns: 1,
    atsSafe: true,
    themeColor: '#5b4fa8',
    featureKeys: ['atsFriendly', 'timeline', 'photo', 'iconContacts', 'colorChange'],
    tags: ['ATS friendly', 'Photo', 'Timeline'],
  }),
  entry({
    id: 'photo-lavender',
    name: 'Lavender',
    subtitle: 'Two-weight name and a soft lavender sidebar',
    industry: 'creative',
    industryLabel: 'Design & Creative',
    description: 'Header with the name in two weights and a round photo on the right; light lavender sidebar with contacts and rating dots.',
    bestFor: 'Graphic design, UI/UX, creative roles',
    fontFamily: 'sans',
    columns: 2,
    atsSafe: false,
    themeColor: '#6b5aa6',
    featureKeys: ['fullSidebar', 'photo', 'iconContacts', 'objective', 'colorChange'],
    tags: ['Photo', '2-Column', 'Pastel'],
  }),
  entry({
    id: 'photo-minimal',
    name: 'Minimal',
    subtitle: 'Grey and black, small centred photo',
    industry: 'engineering',
    industryLabel: 'IT & Operations',
    description: 'Grey and black only, a small centred photo above a letter-spaced name, and a narrow left column.',
    bestFor: 'IT, engineering, any formal application',
    fontFamily: 'sans',
    columns: 2,
    atsSafe: false,
    themeColor: '#555555',
    featureKeys: ['photo', 'iconContacts', 'objective', 'colorChange'],
    tags: ['Photo', '2-Column', 'Minimal'],
  }),
];
