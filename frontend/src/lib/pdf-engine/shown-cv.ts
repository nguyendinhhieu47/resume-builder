/**
 * @file shown-cv.ts
 * @description What the pages of a CV show, as data. Every PDF carries it, so that EzCV can open its
 * own PDF again; whoever gets the file can read it too. So it is written out field by field, and
 * nothing gets in that is not on a page: no hidden entry, no note, no id, no internal title.
 */

import type { CvDetail, DesignConfig, ProfileEntry, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import type { AppLocale } from '../../i18n/locales.ts';
import { getIndustryCopy, resolveEffectiveSectionOrder, resolveSectionHeading } from '../resume-presets.ts';
import { normalizeUrlKey, printedLinks } from './contact-items.ts';
import { getTemplateSpec, resolveSkillLevel, type TemplateStyleSpec } from './template-specs.ts';

/** The entries that are not hidden. Old and imported data may not have the list at all. */
export const visible = <T extends { hidden?: boolean }>(entries: T[] | null | undefined): T[] =>
  (entries ?? []).filter((entry) => entry && !entry.hidden);

const filled = (texts: string[] | null | undefined): string[] => (texts ?? []).filter((text) => text?.trim());

/** Every header draws the photo but the boxed grid, which has no room for it. */
export function drawsPhoto({ content, designConfig }: CvDetail, spec: TemplateStyleSpec): boolean {
  return (
    designConfig?.showAvatar !== false &&
    spec.headerStyle !== 'boxed-grid' &&
    Boolean(content.personalInfo.avatar?.startsWith('data:image/'))
  );
}

/** True for the usual address of a name, "linkedin.com/in/name": it tells no more than "LinkedIn: @name". */
function isUsualAddress(url: string, network: string, handle: string): boolean {
  const key = normalizeUrlKey(url);
  const site = network.replace(/\s+/g, '').toLowerCase();
  if (!key.startsWith(site) || !key.endsWith(handle.toLowerCase())) return false;
  return /^\.(com|net|org|io|dev)\/(in\/|@)?$/.test(key.slice(site.length, key.length - handle.length));
}

/** The page has either "Network: @name" on it or the address. */
function shownProfile({ network, username, url }: ProfileEntry, spec: TemplateStyleSpec) {
  const handle = username?.replace(/^@/, '');
  if (handle && network) return { network, username, url: isUsualAddress(url, network, handle) ? url : '' };
  if (!url) return { network, url: '' };
  const isNetworkSaid =
    spec.contactStyle === 'labelled' ||
    normalizeUrlKey(url).includes(network.replace(/\s+/g, '').toLowerCase());
  return { network: isNetworkSaid ? network : '', url };
}

/** What the pages show, entry by entry. The exports to Word and Markdown have the same. */
export function shownContent(cv: CvDetail, spec: TemplateStyleSpec) {
  const { personalInfo: info, ...content } = cv.content;
  const skillStyle = cv.designConfig?.skillStyle ?? spec.skillStyle;
  const showsLevels = skillStyle === 'bars' || skillStyle === 'dots' || skillStyle === 'stars';

  return {
    personalInfo: {
      fullName: info.fullName,
      title: info.title,
      email: info.email,
      phone: info.phone,
      location: info.location,
      website: info.website,
      linkedin: info.linkedin,
      github: info.github,
      summary: info.summary,
      objective: info.objective,
      dateOfBirth: info.dateOfBirth,
      gender: info.gender,
      avatar: drawsPhoto(cv, spec) ? info.avatar : undefined,
    },
    profiles: printedLinks(cv.content).profiles.map((profile) => shownProfile(profile, spec)),
    experience: visible(content.experience).map((job) => ({
      company: job.company,
      position: job.position,
      location: job.location,
      startDate: job.startDate,
      // "Present" is printed in its place.
      endDate: job.isCurrentRole ? null : job.endDate,
      isCurrentRole: job.isCurrentRole,
      highlights: filled(job.highlights),
    })),
    education: visible(content.education).map((school) => ({
      institution: school.institution,
      degree: school.degree,
      field: school.field,
      startDate: school.startDate,
      endDate: school.endDate,
      gpa: school.gpa,
      highlights: filled(school.highlights),
    })),
    skills: visible(content.skills)
      .filter((skill) => skill.name || skill.keywords?.length)
      .map((skill) => ({
        name: skill.name,
        keywords: filled(skill.keywords),
        level: showsLevels ? resolveSkillLevel(skill).level : undefined,
      })),
    projects: visible(content.projects).map((project) => ({
      name: project.name,
      description: project.description,
      url: project.url,
      technologies: project.technologies,
      highlights: filled(project.highlights),
    })),
    languages: visible(content.languages)
      .filter((entry) => entry.language?.trim())
      .map((entry) => ({
        language: entry.language,
        fluency: entry.fluency,
        certification: entry.certification,
      })),
    // The address of a certificate and of a charity is not printed.
    certifications: visible(content.certifications).map((entry) => ({
      title: entry.title,
      issuer: entry.issuer,
      date: entry.date,
      description: entry.description,
    })),
    awards: visible(content.awards)
      .filter((entry) => entry.title)
      .map((entry) => ({
        title: entry.title,
        awarder: entry.awarder,
        date: entry.date,
        url: entry.url,
        description: entry.description,
      })),
    volunteer: visible(content.volunteer)
      .filter((entry) => entry.position || entry.organization)
      .map((entry) => ({
        organization: entry.organization,
        position: entry.position,
        location: entry.location,
        startDate: entry.startDate,
        endDate: entry.isCurrentRole ? null : entry.endDate,
        isCurrentRole: entry.isCurrentRole,
        highlights: filled(entry.highlights),
      })),
    interests: visible(content.interests)
      .filter((entry) => entry.name || entry.keywords?.length)
      .map((entry) => ({ name: entry.name, keywords: filled(entry.keywords) })),
    references: visible(content.references)
      .filter((entry) => entry.name || entry.company)
      .map((entry) => ({
        name: entry.name,
        position: entry.position,
        company: entry.company,
        email: entry.email,
        phone: entry.phone,
        description: entry.description,
      })),
  };
}

/** The settings one can see on the pages. */
function shownDesign(
  cv: CvDetail,
  design: DesignConfig,
  spec: TemplateStyleSpec,
  content: ReturnType<typeof shownContent>,
  docLang: AppLocale
): DesignConfig {
  const { summary, objective } = content.personalInfo;
  const order = resolveEffectiveSectionOrder(design).filter((key) =>
    key === 'summary' ? Boolean(summary?.trim() || objective?.trim()) : content[key].length > 0
  );

  const ownTitle = (key: ResumeSectionOrderKey) => {
    const title = design.sectionTitles?.[key]?.trim();
    // The title of the summary is not over a career objective.
    if (!title || (key === 'summary' && !summary?.trim())) return undefined;
    return resolveSectionHeading(key, design, '', docLang) === title ? title : undefined;
  };
  const titles = order.flatMap((key) => {
    const title = ownTitle(key);
    return title ? [[key, title] as const] : [];
  });

  // The industry chooses some of the headings, and the word before the tools of a project.
  const { industry } = design;
  const general = { ...design, industry: undefined };
  const showsIndustry =
    order.some((key) => resolveSectionHeading(key, design, '', docLang) !== resolveSectionHeading(key, general, '', docLang)) ||
    (content.projects.some((project) => project.technologies?.length) &&
      getIndustryCopy(industry, docLang).projectTagsLabel !== getIndustryCopy(undefined, docLang).projectTagsLabel);

  return {
    paperSize: design.paperSize,
    documentLanguage: design.documentLanguage,
    fontFamily: design.fontFamily,
    fontSize: design.fontSize,
    // Not drawn, but every CV has one: always the usual value.
    lineHeight: 0.62,
    primaryColor: design.primaryColor,
    marginMm: design.marginMm,
    sidebarPosition: spec.columns === 2 ? design.sidebarPosition : undefined,
    skillStyle: content.skills.length > 0 ? design.skillStyle : undefined,
    avatarShape: drawsPhoto(cv, spec) ? design.avatarShape : undefined,
    industry: showsIndustry ? industry : undefined,
    sectionOrder: order,
    sectionTitles: titles.length > 0 ? Object.fromEntries(titles) : undefined,
  };
}

/** The data attached to a CV's PDF. */
export function pdfAttachment(cv: CvDetail, docLang: AppLocale) {
  const spec = getTemplateSpec(cv.templateId);
  const content = shownContent(cv, spec);
  return {
    format: 'ezcv-resume',
    version: 1,
    templateId: spec.id,
    designConfig: cv.designConfig && shownDesign(cv, cv.designConfig, spec, content, docLang),
    content,
  };
}
