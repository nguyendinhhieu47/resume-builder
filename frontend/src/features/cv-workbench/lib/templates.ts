/**
 * @file templates.ts
 * @description Curated resume templates catalog optimized for Harvard ATS standards and engineering careers.
 */

export type TemplateIndustry = 'all' | 'engineering' | 'executive' | 'finance' | 'creative';

export interface CvTemplate {
  id: string;
  name: string;
  subtitle: string;
  category: 'ats-standard' | 'engineering' | 'executive' | 'modern';
  categoryLabel: string;
  industry: 'engineering' | 'executive' | 'finance' | 'creative';
  industryLabel: string;
  description: string;
  bestFor: string;
  fontFamily: 'serif' | 'sans' | 'mono';
  fontName: string;
  columns: 1 | 2;
  atsScore: number;
  atsSafe: boolean;
  recommended: boolean;
  badge: string;
  tags: string[];
  features: string[];
  themeColor: string;
  imageUrl?: string;
}

export const RESUME_TEMPLATES: CvTemplate[] = [
  {
    id: 'harvard-ats-clean',
    name: 'Harvard ATS Standard',
    subtitle: 'The gold standard single-column format vetted by Fortune 500 recruiters',
    category: 'ats-standard',
    categoryLabel: '100% ATS Standard',
    industry: 'finance',
    industryLabel: 'Finance & Tech',
    description:
      'Classic single-column serif template modeled after Harvard University guidelines. Proven to achieve 100% parseability rates across Workday, Greenhouse, Taleo, and Lever without multi-column parsing traps.',
    bestFor: 'Software Engineers, Architects, Researchers, Finance & Quant Professionals',
    fontFamily: 'serif',
    fontName: 'Times New Roman & Georgia',
    columns: 1,
    atsScore: 100,
    atsSafe: true,
    recommended: true,
    badge: 'FAANG Recommended',
    tags: ['100% ATS Safe', '1-Column', 'Serif Typography', 'Workday Certified'],
    features: [
      'Zero-column parsing traps for automated applicant trackers',
      'Classical serif typographic hierarchy with generous reading line-length',
      'Standardized section dividers recognized by regex & LLM parsers',
      'Optimized for multi-page document pagination without header orphans',
    ],
    themeColor: '#1e293b',
    imageUrl: '/templates/jpg/onyx.jpg',
  },
  {
    id: 'tech-minimal',
    name: 'Silicon Valley Minimal',
    subtitle: 'Clean modern sans-serif aesthetic preferred by tech startups & scaleups',
    category: 'engineering',
    categoryLabel: 'Modern Engineering',
    industry: 'engineering',
    industryLabel: 'Engineering & Tech',
    description:
      'A sleek, high-clarity template built with modern neutral sans-serif typography. Features understated section dividers and crisp bullet metrics that highlight engineering impact and architectural scale.',
    bestFor: 'Full-Stack Developers, Cloud Engineers, Tech Leads, Product Engineers',
    fontFamily: 'sans',
    fontName: 'Inter / System Sans',
    columns: 1,
    atsScore: 98,
    atsSafe: true,
    recommended: false,
    badge: 'Popular in Tech',
    tags: ['Modern Sans', 'High Readability', 'Impact Focused', '1-Column'],
    features: [
      'High contrast modern sans-serif typography for effortless screen scanning',
      'Accent divider lines emphasizing technical career progression',
      'Quantified Google XYZ metric highlights styled for rapid reading',
      'Full ATS token alignment matching modern JSON resume schemas',
    ],
    themeColor: '#0ea5e9',
    imageUrl: '/templates/jpg/rhyhorn.jpg',
  },
  {
    id: 'terminal-noir',
    name: 'Terminal Noir Developer',
    subtitle: 'Code-first monospace theme built for systems, kernel & security engineers',
    category: 'engineering',
    categoryLabel: 'Developer First',
    industry: 'engineering',
    industryLabel: 'Engineering & SRE',
    description:
      'Developer-inspired monospace design with subtle CLI comments, code-block metrics, and clean technical syntax. Designed for engineers who want their resume to reflect their craft while maintaining ATS parsing integrity.',
    bestFor: 'Systems Engineers, Kernel/eBPF Developers, DevOps/SRE, Security Researchers',
    fontFamily: 'mono',
    fontName: 'JetBrains Mono / Courier',
    columns: 1,
    atsScore: 97,
    atsSafe: true,
    recommended: false,
    badge: 'Hacker Standard',
    tags: ['Monospace', 'Systems & SRE', 'Terminal Style', 'Code Blocks'],
    features: [
      'Monospace character alignment matching terminal log aesthetics',
      'Command-line prompt indicators for candidate headline and projects',
      'Engineered for maximum keyword density in technical competency sections',
      '100% text-based rendering with zero hidden canvas layers',
    ],
    themeColor: '#10b981',
    imageUrl: '/templates/jpg/porygon.jpg',
  },
  {
    id: 'executive-serif',
    name: 'Executive Leadership',
    subtitle: 'Distinguished editorial layout for senior directors, VPs, and engineering managers',
    category: 'executive',
    categoryLabel: 'Executive & VP',
    industry: 'executive',
    industryLabel: 'Executive & Leadership',
    description:
      'Prestigious serif layout with centered executive headers, balanced whitespace, and subtle divider rules. Crafted for senior engineering leaders whose career narratives emphasize team growth and strategic business ROI.',
    bestFor: 'Engineering Directors, VPs of Engineering, CTOs, Principal Staff Architects',
    fontFamily: 'serif',
    fontName: 'Georgia & Garamond',
    columns: 1,
    atsScore: 96,
    atsSafe: true,
    recommended: false,
    badge: 'Executive Level',
    tags: ['Leadership', 'Editorial Elegance', 'Generous Margins', 'Board Ready'],
    features: [
      'Balanced executive summary frame for organizational leadership narratives',
      'Small-caps typographic section headers with refined letter-spacing',
      'Dedicated alignment for team scale, P&L responsibility, and company impact',
      'A4 multi-page pagination with formal running headers',
    ],
    themeColor: '#7c3aed',
    imageUrl: '/templates/jpg/scizor.jpg',
  },
  {
    id: 'compact-dense',
    name: 'High-Density Systems',
    subtitle: 'Space-optimized layout for veteran engineers with 10+ years of dense career milestones',
    category: 'engineering',
    categoryLabel: 'Dense Technical',
    industry: 'engineering',
    industryLabel: 'Systems & Architecture',
    description:
      'Engineered with compact vertical rhythm (1.25 line-height) and tight section spacing, allowing senior engineers with extensive patent, publication, and project portfolios to fit substantial experience into compact pages.',
    bestFor: 'Senior Staff / Principal Engineers with 10+ years experience, Academics',
    fontFamily: 'sans',
    fontName: 'Roboto / SF Pro',
    columns: 1,
    atsScore: 97,
    atsSafe: true,
    recommended: false,
    badge: 'Maximum Density',
    tags: ['High Density', 'Space Saver', 'Patent & Publications', 'Compact Margins'],
    features: [
      'Tighter margin box maximizing printable surface on standard A4 paper',
      'Horizontal multi-column skills matrix fitting 40+ technologies in compact space',
      'Compact bullet point padding preventing premature multi-page spillovers',
      'Clean parsing tokens matching enterprise ATS scanners',
    ],
    themeColor: '#f59e0b',
    imageUrl: '/templates/jpg/kakuna.jpg',
  },
  {
    id: 'modern-split',
    name: 'Modern Dual-Column',
    subtitle: 'Contemporary hybrid layout featuring a structured contact & skills sidebar',
    category: 'modern',
    categoryLabel: 'Modern Hybrid',
    industry: 'creative',
    industryLabel: 'Creative & Product',
    description:
      'A structured dual-column layout with a left sidebar dedicated to contact details, skills badges, certifications, and awards, accompanied by a spacious main column for work experience and technical projects.',
    bestFor: 'Design Engineers, Frontend Leads, Product Managers, Startup Applicants',
    fontFamily: 'sans',
    fontName: 'Inter / Helvetica',
    columns: 2,
    atsScore: 92,
    atsSafe: true,
    recommended: false,
    badge: 'Visual Impact',
    tags: ['2-Column Hybrid', 'Sidebar Layout', 'Skills Showcase', 'Portfolio Ready'],
    features: [
      '30/70 spatial balance between credentials sidebar and career narrative',
      'Linear DOM ordering ensuring text remains sequential for ATS crawlers',
      'Dedicated sidebar cards for competencies, certifications, and languages',
      'Eye-catching visual presence ideal for human recruiters and direct email',
    ],
    themeColor: '#6366f1',
    imageUrl: '/templates/jpg/ditgar.jpg',
  },
  {
    id: 'corporate-clean',
    name: 'Bronzor Corporate',
    subtitle: 'Polished 2-column corporate format with subtle section rules for finance & consulting',
    category: 'modern',
    categoryLabel: 'Corporate 2-Column',
    industry: 'finance',
    industryLabel: 'Finance & Corporate',
    description:
      'Clean and authoritative dual-column template with a dedicated credentials sidebar, suited for consulting, corporate, banking, and business analysis roles.',
    bestFor: 'Business Analysts, Management Consultants, Financial Analysts, Operations',
    fontFamily: 'sans',
    fontName: 'Inter / Helvetica',
    columns: 2,
    atsScore: 93,
    atsSafe: true,
    recommended: false,
    badge: 'Corporate Standard',
    tags: ['2-Column', 'Corporate', 'Finance', 'Consulting'],
    features: [
      'Crisp dual-column division separating credentials from work narrative',
      'Understated section rules preserving professional elegance',
      'Structured skills display fitting multiple competency tiers',
    ],
    themeColor: '#059669',
    imageUrl: '/templates/jpg/bronzor.jpg',
  },
  {
    id: 'editorial-kicker',
    name: 'Smeargle Editorial',
    subtitle: 'Refined single-column layout with large display headline for product writers & designers',
    category: 'modern',
    categoryLabel: 'Editorial Design',
    industry: 'creative',
    industryLabel: 'Creative & Editorial',
    description:
      'Editorial layout inspired by magazine publications with refined serif headings, standfirst summaries, and clean single-column structure.',
    bestFor: 'Technical Writers, Product Designers, Content Strategists, DevRel',
    fontFamily: 'serif',
    fontName: 'Georgia & Instrument Serif',
    columns: 1,
    atsScore: 95,
    atsSafe: true,
    recommended: false,
    badge: 'Editorial Choice',
    tags: ['1-Column', 'Editorial', 'Typography', 'Creative'],
    features: [
      'Classic publication typographic treatment for narrative strength',
      'Generous whitespace with focused reading line-lengths',
      '100% single-column layout with high ATS extractability',
    ],
    themeColor: '#d97706',
    imageUrl: '/templates/jpg/smeargle.jpg',
  },
];

export function getTemplateById(id: string): CvTemplate {
  return RESUME_TEMPLATES.find((t) => t.id === id) || RESUME_TEMPLATES[0];
}
