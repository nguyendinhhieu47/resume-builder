/**
 * @file starter-cv.ts
 * @description What a new CV starts with: nothing, or the sample of an industry.
 */

import type { CvContent, DesignConfig, IndustryPresetId } from '@/contracts/cv.contract';
import type { AppLocale } from '../i18n/locales.ts';
import { getTemplateSpec } from './pdf-engine/template-specs.ts';
import { getIndustryPreset } from './resume-presets.ts';
import { createLocalizedStarterContent } from './starter-cv-locales.ts';

/** The size and margin are the template's own: a new CV looks like its picture in the gallery. */
function createPresetDesignConfig(
  industry: IndustryPresetId,
  templateId: string,
  docLang?: AppLocale
): DesignConfig {
  const { defaultBaseFontSize, defaultMarginMm } = getTemplateSpec(templateId);
  return {
    paperSize: 'a4',
    fontSize: defaultBaseFontSize,
    // Not drawn: the PDF engine takes the line height from the template.
    lineHeight: 0.62,
    marginMm: defaultMarginMm,
    industry,
    ...(docLang ? { documentLanguage: docLang } : {}),
    sectionOrder: [...getIndustryPreset(industry).sectionOrder],
  };
}

/**
 * Creates an empty resume: the general section layout with every field blank, so the user
 * writes from scratch instead of deleting sample content.
 */
export function createBlankCv(
  docLang?: AppLocale,
  templateId: string = getIndustryPreset('general').defaultTemplateId
): {
  templateId: string;
  designConfig: DesignConfig;
  content: CvContent;
} {
  return {
    templateId,
    designConfig: createPresetDesignConfig('general', templateId, docLang),
    content: {
      personalInfo: {
        fullName: '',
        title: '',
        email: '',
        phone: '',
        location: '',
        website: '',
        summary: '',
      },
      profiles: [],
      experience: [],
      education: [],
      skills: [],
      projects: [],
      languages: [],
      certifications: [],
      awards: [],
      interests: [],
      volunteer: [],
      references: [],
    },
  };
}

/**
 * Generates realistic, industry-tailored & language-localized starter CV content when creating a new resume.
 */
export function createStarterCvForIndustry(
  industry: IndustryPresetId,
  docLang?: AppLocale,
  templateId: string = getIndustryPreset(industry).defaultTemplateId
): {
  title: string;
  templateId: string;
  designConfig: DesignConfig;
  content: CvContent;
} {
  const designConfig = createPresetDesignConfig(industry, templateId, docLang);

  if (docLang && docLang !== 'en') {
    const localized = createLocalizedStarterContent(industry, docLang);
    return {
      title: localized.title,
      templateId,
      designConfig,
      content: localized.content,
    };
  }

  switch (industry) {
    case 'business':
      return {
        title: 'Growth Marketing & Commercial Lead CV',
        templateId,
        designConfig,
        content: {
          personalInfo: {
            fullName: 'Cleopatra',
            title: 'Growth Marketing Manager | B2B SaaS & Omnichannel Revenue',
            email: 'cleopatra@example.com',
            phone: '+84 909 123 456',
            location: 'Ho Chi Minh City, Vietnam',
            website: 'https://cleopatra.example.com',
            summary:
              'Revenue-driven Marketing Manager with 6+ years scaling B2B & e-commerce acquisition across APAC. Managed $1.5M annual performance budgets, lifting qualified pipeline by 68% YoY and improving ROAS from 2.4x to 4.3x through lifecycle automation and data-backed experimentation.',
          },
          profiles: [
            {
              id: crypto.randomUUID(),
              network: 'LinkedIn',
              username: 'cleopatra-example',
              url: 'https://linkedin.com/in/cleopatra-example',
              hidden: false,
            },
          ],
          experience: [
            {
              id: crypto.randomUUID(),
              company: 'VinaCommerce Group',
              position: 'Senior Growth Marketing Manager',
              location: 'Ho Chi Minh City',
              startDate: '2023-02',
              endDate: null,
              isCurrentRole: true,
              hidden: false,
              highlights: [
                'Scaled paid & organic acquisition funnels to generate $4.2M incremental ARR while reducing customer acquisition cost (CAC) by 27%.',
                'Led a 9-person performance, content, and CRM team executing 24+ A/B conversion experiments per quarter.',
              ],
            },
          ],
          projects: [
            {
              id: crypto.randomUUID(),
              name: 'APAC Enterprise Demand Generation Launch',
              description: 'Account-based marketing (ABM) & webinar funnel targeting mid-market CFOs.',
              url: '',
              technologies: ['HubSpot', 'Google Ads', 'LinkedIn ABM', 'GA4'],
              highlights: [
                'Generated 340+ SQLs and $1.1M closed-won revenue within 2 quarters at 4.5x ROAS.',
              ],
              hidden: false,
            },
          ],
          education: [
            {
              id: crypto.randomUUID(),
              institution: 'Foreign Trade University (FTU)',
              degree: 'Bachelor of International Business Economics',
              field: 'Marketing & Finance',
              startDate: '2015-09',
              endDate: '2019-06',
              gpa: '3.7 / 4.0',
              highlights: [],
              hidden: false,
            },
          ],
          skills: [
            {
              id: crypto.randomUUID(),
              name: 'Growth & Analytics',
              category: 'Marketing',
              keywords: ['Performance Marketing', 'CRM Lifecycle', 'GA4', 'HubSpot', 'P&L Forecasting'],
              hidden: false,
            },
          ],
          languages: [
            {
              id: crypto.randomUUID(),
              language: 'English',
              fluency: 'fluent',
              certification: 'IELTS 8.0',
              hidden: false,
            },
            {
              id: crypto.randomUUID(),
              language: 'Vietnamese',
              fluency: 'native',
              certification: '',
              hidden: false,
            },
          ],
          certifications: [],
          awards: [],
          interests: [],
          volunteer: [],
          references: [],
        },
      };

    case 'creative':
      return {
        title: 'Senior Product & UX Designer CV',
        templateId,
        designConfig,
        content: {
          personalInfo: {
            fullName: 'Leonardo da Vinci',
            title: 'Senior Product Designer | Design Systems & Consumer Mobile',
            email: 'leonardo@example.com',
            phone: '+84 918 222 333',
            location: 'Da Nang, Vietnam',
            website: 'https://leonardo.example.com',
            summary:
              'Product Designer with 6+ years crafting high-converting consumer apps and accessible multi-brand design systems. Partnered closely with product and engineering squads to lift checkout completion by 31% across 2.5M monthly active users.',
          },
          profiles: [
            {
              id: crypto.randomUUID(),
              network: 'Behance',
              username: 'leonardo-example',
              url: 'https://behance.net/leonardo-example',
              hidden: false,
            },
            {
              id: crypto.randomUUID(),
              network: 'LinkedIn',
              username: 'leonardo-example',
              url: 'https://linkedin.com/in/leonardo-example',
              hidden: false,
            },
          ],
          projects: [
            {
              id: crypto.randomUUID(),
              name: 'OnePay Mobile Checkout & Tokenized Design System',
              description: 'End-to-end UX overhaul and 120-component WCAG AA Figma library.',
              url: 'https://leonardo.example.com/onepay',
              technologies: ['Figma', 'Design Tokens', 'Usability Testing', 'Prototyping'],
              highlights: [
                'Increased mobile payment completion from 58% to 81% after moderated usability testing with 35 users.',
              ],
              hidden: false,
            },
          ],
          experience: [
            {
              id: crypto.randomUUID(),
              company: 'Studio Flow Digital',
              position: 'Senior Product Designer',
              location: 'Hybrid',
              startDate: '2022-06',
              endDate: null,
              isCurrentRole: true,
              hidden: false,
              highlights: [
                'Led unified design system adoption across 5 product squads, cutting UI handoff turnaround time by 40%.',
              ],
            },
          ],
          education: [
            {
              id: crypto.randomUUID(),
              institution: 'RMIT University',
              degree: 'Bachelor of Design (Digital Media)',
              field: 'Interaction Design',
              startDate: '2016-09',
              endDate: '2020-05',
              gpa: 'Distinction',
              highlights: [],
              hidden: false,
            },
          ],
          skills: [
            {
              id: crypto.randomUUID(),
              name: 'Design & Research',
              category: 'Design',
              keywords: ['Figma', 'Design Systems', 'Wireframing', 'User Research', 'Information Architecture'],
              hidden: false,
            },
          ],
          languages: [
            {
              id: crypto.randomUUID(),
              language: 'English',
              fluency: 'fluent',
              certification: 'IELTS 7.5',
              hidden: false,
            },
          ],
          certifications: [],
          awards: [],
          interests: [],
          volunteer: [],
          references: [],
        },
      };

    case 'academic':
      return {
        title: 'Clinical Research & Academic CV',
        templateId,
        designConfig,
        content: {
          personalInfo: {
            fullName: 'Dr. Hippocrates, MD, MSc',
            title: 'Clinical Research Fellow & Attending Physician | Internal Medicine',
            email: 'dr.hippocrates@example.org',
            phone: '+84 903 888 999',
            location: 'Hanoi, Vietnam',
            website: '',
            summary:
              'Board-certified Internal Medicine physician and clinical researcher with 7+ years in hospital practice and multi-center cohort studies. Published 11 peer-reviewed articles and mentored 45+ medical residents in evidence-based diagnostics.',
          },
          profiles: [
            {
              id: crypto.randomUUID(),
              network: 'ORCID',
              username: '0000-0002-1825-0097',
              url: 'https://orcid.org/0000-0002-1825-0097',
              hidden: false,
            },
            {
              id: crypto.randomUUID(),
              network: 'Google Scholar',
              username: 'hippocrates-example',
              url: 'https://scholar.google.com',
              hidden: false,
            },
          ],
          education: [
            {
              id: crypto.randomUUID(),
              institution: 'Hanoi Medical University',
              degree: 'Doctor of Medicine (MD) & MSc in Clinical Epidemiology',
              field: 'Internal Medicine',
              startDate: '2012-09',
              endDate: '2019-06',
              gpa: 'Honors',
              highlights: [],
              hidden: false,
            },
          ],
          experience: [
            {
              id: crypto.randomUUID(),
              company: 'Central University Hospital',
              position: 'Attending Physician & Clinical Instructor',
              location: 'Hanoi',
              startDate: '2020-01',
              endDate: null,
              isCurrentRole: true,
              hidden: false,
              highlights: [
                'Managed inpatient & outpatient care for 1,200+ cardiology and metabolic patients annually with 98% adherence to care pathways.',
                'Mentored 45+ undergraduate medical students and clinical interns during ward rotations.',
              ],
            },
          ],
          projects: [
            {
              id: crypto.randomUUID(),
              name: 'Early Cardiometabolic Risk Stratification Cohort (n = 1,850)',
              description: 'Prospective multi-center study funded by National Health Research Grant.',
              url: '',
              technologies: ['Clinical Trial', 'Biostatistics (R)', 'IRB Protocol'],
              highlights: [
                'Published lead-author findings demonstrating a 21% improvement in early triage sensitivity.',
              ],
              hidden: false,
            },
          ],
          certifications: [
            {
              id: crypto.randomUUID(),
              title: 'National Medical Practitioner License',
              issuer: 'Ministry of Health',
              date: '2020',
              url: '',
              description: 'Active Board Licensure',
              hidden: false,
            },
          ],
          skills: [
            {
              id: crypto.randomUUID(),
              name: 'Clinical & Research Competencies',
              category: 'Healthcare',
              keywords: ['Internal Medicine', 'Clinical Trials', 'Biostatistics (R / SPSS)', 'Patient Counseling'],
              hidden: false,
            },
          ],
          languages: [
            {
              id: crypto.randomUUID(),
              language: 'English',
              fluency: 'fluent',
              certification: 'Medical English C1',
              hidden: false,
            },
            {
              id: crypto.randomUUID(),
              language: 'French',
              fluency: 'intermediate',
              certification: 'DELF B1',
              hidden: false,
            },
          ],
          awards: [],
          interests: [],
          volunteer: [],
          references: [],
        },
      };

    case 'tech':
      return {
        title: 'Senior Software Engineer CV',
        templateId,
        designConfig,
        content: {
          personalInfo: {
            fullName: 'Ada Lovelace',
            title: 'Senior Full-Stack & Cloud Engineer | Go, TypeScript & PostgreSQL',
            email: 'ada.lovelace@example.com',
            phone: '+1 (555) 019-2834',
            location: 'San Francisco, CA',
            website: 'https://ada-lovelace.example.com',
            summary:
              'Software Engineer with 7+ years designing resilient cloud APIs and interactive web platforms. Scaled distributed services to 120k RPS, cut infrastructure costs by 35%, and led agile engineering squads.',
          },
          profiles: [
            {
              id: crypto.randomUUID(),
              network: 'GitHub',
              username: 'ada-lovelace-example',
              url: 'https://github.com/ada-lovelace-example',
              hidden: false,
            },
            {
              id: crypto.randomUUID(),
              network: 'LinkedIn',
              username: 'ada-lovelace-example',
              url: 'https://linkedin.com/in/ada-lovelace-example',
              hidden: false,
            },
          ],
          skills: [
            {
              id: crypto.randomUUID(),
              name: 'Backend & Cloud',
              category: 'Engineering',
              keywords: ['Go', 'TypeScript', 'Next.js', 'PostgreSQL', 'Docker', 'AWS'],
              hidden: false,
            },
          ],
          experience: [
            {
              id: crypto.randomUUID(),
              company: 'CloudScale Systems',
              position: 'Senior Backend Engineer',
              location: 'San Francisco, CA',
              startDate: '2022-04',
              endDate: null,
              isCurrentRole: true,
              hidden: false,
              highlights: [
                'Architected event-driven Go & PostgreSQL services handling 120k req/s with 99.99% uptime.',
                'Reduced P95 API latency by 42% through query indexing and Redis read-through caching.',
              ],
            },
          ],
          projects: [
            {
              id: crypto.randomUUID(),
              name: 'EzCV Client-Side WASM PDF Engine',
              description: 'Zero-latency browser PDF compiler with live high-DPI canvas preview.',
              url: 'https://github.com/ada-lovelace-example/ezcv',
              technologies: ['Rust WASM', 'TypeScript', 'React 19'],
              highlights: [
                'Delivered 100% pixel-identical PDF preview and 20ms in-memory document compilation.',
              ],
              hidden: false,
            },
          ],
          education: [
            {
              id: crypto.randomUUID(),
              institution: 'University of California, Berkeley',
              degree: 'B.S. in Computer Science',
              field: 'Computer Systems',
              startDate: '2015-09',
              endDate: '2019-05',
              gpa: '3.8 / 4.0',
              highlights: [],
              hidden: false,
            },
          ],
          languages: [
            {
              id: crypto.randomUUID(),
              language: 'English',
              fluency: 'native',
              certification: '',
              hidden: false,
            },
          ],
          certifications: [],
          awards: [],
          interests: [],
          volunteer: [],
          references: [],
        },
      };

    default:
      return {
        title: 'Professional Resume',
        templateId,
        designConfig,
        content: {
          personalInfo: {
            fullName: 'Gustave Eiffel',
            title: 'Senior Project & Operations Manager | Cross-Functional Delivery',
            email: 'gustave.eiffel@example.com',
            phone: '+1 (555) 234-5678',
            location: 'New York, NY',
            website: 'https://gustave-eiffel.example.com',
            summary:
              'Project & Operations Manager with 6+ years leading cross-functional initiatives, optimizing vendor budgets up to $2.5M, and improving on-time delivery rates across global teams.',
          },
          profiles: [
            {
              id: crypto.randomUUID(),
              network: 'LinkedIn',
              username: 'gustave-eiffel-example',
              url: 'https://linkedin.com/in/gustave-eiffel-example',
              hidden: false,
            },
          ],
          experience: [
            {
              id: crypto.randomUUID(),
              company: 'Apex Global Solutions',
              position: 'Senior Operations Manager',
              location: 'New York, NY',
              startDate: '2022-01',
              endDate: null,
              isCurrentRole: true,
              hidden: false,
              highlights: [
                'Streamlined quarterly resource planning across 5 departments, cutting delivery delays by 38% and saving $320K annually.',
                'Led onboarding and KPI governance for 25+ strategic vendor partnerships.',
              ],
            },
          ],
          education: [
            {
              id: crypto.randomUUID(),
              institution: 'New York University',
              degree: 'B.S. in Business Administration & Management',
              field: 'Operations Management',
              startDate: '2015-09',
              endDate: '2019-05',
              gpa: '3.7 / 4.0',
              highlights: [],
              hidden: false,
            },
          ],
          skills: [
            {
              id: crypto.randomUUID(),
              name: 'Core Competencies',
              category: 'Operations',
              keywords: ['Project Delivery', 'Stakeholder Alignment', 'Budgeting', 'Process Automation', 'Power BI'],
              hidden: false,
            },
          ],
          projects: [
            {
              id: crypto.randomUUID(),
              name: 'Global Vendor Consolidation Initiative',
              description: 'Standardized procurement contracts and SLA scorecards across 3 regions.',
              url: '',
              technologies: ['Operations', 'Vendor SLA', 'Power BI'],
              highlights: [
                'Reduced annual vendor spend by 19% while lifting SLA compliance from 84% to 97%.',
              ],
              hidden: false,
            },
          ],
          languages: [
            {
              id: crypto.randomUUID(),
              language: 'English',
              fluency: 'native',
              certification: '',
              hidden: false,
            },
            {
              id: crypto.randomUUID(),
              language: 'Spanish',
              fluency: 'professional',
              certification: 'DELE B2',
              hidden: false,
            },
          ],
          certifications: [],
          awards: [],
          interests: [],
          volunteer: [],
          references: [],
        },
      };
  }
}
