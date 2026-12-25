import type { CvContent, DesignConfig } from '../../contracts/cv.contract.ts';
import { getTemplateSpec } from '../pdf-engine/template-specs.ts';
import type { CoverFigureId, CoverProfile } from './types.ts';
import { ADA } from './ada.ts';
import { BABBAGE } from './babbage.ts';
import { CLEOPATRA } from './cleopatra.ts';
import { DARWIN } from './darwin.ts';
import { EIFFEL } from './eiffel.ts';
import { GALILEO } from './galileo.ts';
import { GUTENBERG } from './gutenberg.ts';
import { LEONARDO } from './leonardo.ts';
import { MACHIAVELLI } from './machiavelli.ts';
import { MICHELANGELO } from './michelangelo.ts';
import { MOZART } from './mozart.ts';
import { NAPOLEON } from './napoleon.ts';
import { NEWTON } from './newton.ts';
import { NIGHTINGALE } from './nightingale.ts';
import { SHAKESPEARE } from './shakespeare.ts';
import { SUN_TZU } from './sun-tzu.ts';

export type { CoverFigureId } from './types.ts';

const PROFILES: Record<CoverFigureId, CoverProfile> = {
  leonardo: LEONARDO,
  ada: ADA,
  babbage: BABBAGE,
  napoleon: NAPOLEON,
  newton: NEWTON,
  shakespeare: SHAKESPEARE,
  nightingale: NIGHTINGALE,
  darwin: DARWIN,
  eiffel: EIFFEL,
  'sun-tzu': SUN_TZU,
  gutenberg: GUTENBERG,
  machiavelli: MACHIAVELLI,
  galileo: GALILEO,
  michelangelo: MICHELANGELO,
  cleopatra: CLEOPATRA,
  mozart: MOZART,
};

/** Who stands on the cover of each template without a photo. The photo covers use `role-samples`. */
export const COVER_FIGURE: Readonly<Record<string, CoverFigureId>> = {
  'harvard-ats-clean': 'leonardo',
  'tech-minimal': 'ada',
  'terminal-noir': 'babbage',
  'executive-serif': 'napoleon',
  'compact-dense': 'newton',
  'editorial-kicker': 'shakespeare',
  bronzor: 'nightingale',
  kakuna: 'darwin',
  lapras: 'eiffel',
  meowth: 'sun-tzu',
  onyx: 'gutenberg',
  persian: 'machiavelli',
  porygon: 'galileo',
  rhyhorn: 'michelangelo',
  scizor: 'cleopatra',
  smeargle: 'mozart',
  'timeline-atlas': 'newton',
  'brutalist-mono': 'babbage',
  'modern-split': 'gutenberg',
  'corporate-clean': 'machiavelli',
  azurill: 'ada',
  chikorita: 'cleopatra',
  ditgar: 'galileo',
  ditto: 'leonardo',
  gengar: 'sun-tzu',
  glalie: 'napoleon',
  leafish: 'nightingale',
  pikachu: 'mozart',
  'swiss-grid': 'michelangelo',
  'monolith-dark': 'shakespeare',
  'ribbon-creative': 'darwin',
  'nordic-pastel': 'eiffel',
};

const uuid = (): string => globalThis.crypto.randomUUID();

function toContent(p: CoverProfile): CvContent {
  const { fullName, title, email, phone = '', location, summary } = p;
  return {
    personalInfo: { fullName, title, email, phone, location, website: '', summary },
    profiles: [],
    experience: p.experience.map((e) => ({ ...e, id: uuid(), isCurrentRole: e.endDate === null, hidden: false })),
    education: p.education.map((e) => ({ ...e, id: uuid(), hidden: false })),
    skills: p.skills.map((s) => ({ ...s, id: uuid(), category: 'General', hidden: false })),
    projects: p.projects.map((e) => ({ ...e, id: uuid(), url: '', technologies: [], hidden: false })),
    languages: p.languages.map((l) => ({ ...l, id: uuid(), hidden: false })),
    certifications: [],
    awards: p.awards.map((a) => ({ ...a, id: uuid(), hidden: false })),
    interests: p.interests.map((i) => ({ ...i, id: uuid(), hidden: false })),
    volunteer: [],
    references: [],
  };
}

/** The CV on the cover of a template, in the template's own margins and type size. */
export function createCoverCv(templateId: string): {
  title: string;
  templateId: string;
  designConfig: DesignConfig;
  content: CvContent;
} {
  if (!Object.hasOwn(COVER_FIGURE, templateId)) throw new Error(`No cover figure for ${templateId}`);
  const profile = PROFILES[COVER_FIGURE[templateId]];
  const spec = getTemplateSpec(templateId);
  return {
    title: `${profile.fullName} CV`,
    templateId,
    designConfig: {
      paperSize: 'a4',
      fontSize: spec.defaultBaseFontSize,
      // Not drawn: the PDF engine takes the line height from the template.
      lineHeight: 0.62,
      marginMm: spec.defaultMarginMm,
      industry: 'general',
      documentLanguage: 'en',
    },
    content: toContent(profile),
  };
}
