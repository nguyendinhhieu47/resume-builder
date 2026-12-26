/**
 * @file resume-presets.ts
 * @description Multi-industry preset definitions, header contact deduplication,
 * legacy LinkedIn/GitHub -> Profiles migration, and adaptive section order/title resolution.
 * Every page that draws a CV loads this; the sample CVs are in `starter-cv`.
 *
 * Pure TypeScript module (zero React/DOM dependencies) shared by Editor UI, PDF Engine,
 * Dashboard New-Resume wizard, and Node unit tests.
 */

import type {
  CvContent,
  CvDetail,
  DesignConfig,
  IndustryPresetId,
  ProfileEntry,
  ResumeSectionOrderKey,
} from '@/contracts/cv.contract';
import { normalizeLocale } from '../i18n/locales.ts';
import { ALL_PDF_LABELS_BY_LOCALE } from './pdf-engine/pdf-labels.ts';
import { buildContactItems, normalizeUrlKey } from './pdf-engine/contact-items.ts';
import type { ResumePdfLabels } from './pdf-engine/pdf-theme.ts';
import { CJK_INDUSTRY_COPY_OVERRIDES } from './industry-copy-cjk.ts';

export const ALL_RESUME_SECTION_KEYS: ResumeSectionOrderKey[] = [
  'summary',
  'experience',
  'projects',
  'education',
  'skills',
  'languages',
  'certifications',
  'awards',
  'volunteer',
  'interests',
  'references',
];

export interface IndustryCopyPack {
  label: string;
  shortLabel: string;
  description: string;
  headlinePlaceholder: string;
  summaryPlaceholder: string;
  atsTipBody: string;
  projectSectionTitle: string;
  projectNameLabel: string;
  projectNamePlaceholder: string;
  projectTagsLabel: string;
  projectTagsPlaceholder: string;
  projectBulletPlaceholder: string;
  skillCategoryPlaceholder: string;
  skillToolsPlaceholder: string;
  sectionHeadings?: Partial<Record<ResumeSectionOrderKey, string>>;
}

export interface IndustryPresetDefinition {
  id: IndustryPresetId;
  defaultTemplateId: string;
  sectionOrder: ResumeSectionOrderKey[];
  suggestedNetworks: string[];
  copy: {
    en: IndustryCopyPack;
    vi: IndustryCopyPack;
  };
}

export const INDUSTRY_PRESETS: Record<IndustryPresetId, IndustryPresetDefinition> = {
  general: {
    id: 'general',
    defaultTemplateId: 'harvard-ats-clean',
    sectionOrder: [
      'summary',
      'experience',
      'education',
      'skills',
      'projects',
      'languages',
      'certifications',
      'awards',
      'volunteer',
      'interests',
      'references',
    ],
    suggestedNetworks: [
      'LinkedIn',
      'Portfolio',
      'Website',
      'Substack',
      'Medium',
      'X / Twitter',
      'YouTube',
      'Behance',
      'GitHub',
    ],
    copy: {
      en: {
        label: 'General / Corporate & Operations',
        shortLabel: 'General',
        description: 'Balanced layout suited for operations, HR, consulting, and cross-functional roles.',
        headlinePlaceholder: 'e.g. Senior Operations Manager | Process Optimization',
        summaryPlaceholder: 'e.g. Operations leader with 6+ years streamlining cross-functional workflows, reducing vendor costs by 22%, and leading 30-person regional teams...',
        atsTipBody: 'Keep your summary focused (35–60 words). Highlight years of experience, core domain expertise, and 1–2 measurable outcomes (%, $, headcount, or turnaround time).',
        projectSectionTitle: 'Key Projects & Initiatives',
        projectNameLabel: 'Project / Initiative Name',
        projectNamePlaceholder: 'e.g. Regional Supply Chain ERP Rollout',
        projectTagsLabel: 'Tools, Skills & Methods',
        projectTagsPlaceholder: 'e.g. SAP, Six Sigma, Stakeholder Management, Power BI...',
        projectBulletPlaceholder: 'e.g. Streamlined procurement approval cycle across 4 branches, cutting lead time by 35%...',
        skillCategoryPlaceholder: 'e.g. Operations & Analytics',
        skillToolsPlaceholder: 'e.g. Project Management, Excel, Power BI, Vendor Negotiation...',
        sectionHeadings: {
          projects: 'Key Projects & Initiatives',
          skills: 'Core Competencies & Skills',
        },
      },
      vi: {
        label: 'Đa ngành / Doanh nghiệp & Vận hành',
        shortLabel: 'Đa ngành',
        description: 'Bố cục cân đối, rõ ràng cho Quản trị, Nhân sự, Vận hành, Logistics và Tư vấn.',
        headlinePlaceholder: 'Ví dụ: Trưởng phòng Vận hành | Tối ưu Quy trình Chuỗi cung ứng',
        summaryPlaceholder: 'Ví dụ: Chuyên gia Quản trị Vận hành với hơn 6 năm kinh nghiệm chuẩn hóa quy trình liên phòng ban, tiết kiệm 22% chi phí nhà cung cấp...',
        atsTipBody: 'Giữ phần tóm tắt súc tích (35–60 từ). Nêu rõ số năm kinh nghiệm, chuyên môn cốt lõi và 1–2 kết quả định lượng nổi bật (%, doanh thu, quy mô nhân sự, thời gian xử lý).',
        projectSectionTitle: 'Dự án & Sáng kiến tiêu biểu',
        projectNameLabel: 'Tên dự án / Sáng kiến',
        projectNamePlaceholder: 'Ví dụ: Chuyển đổi hệ thống ERP quản lý kho vận toàn miền Nam',
        projectTagsLabel: 'Công cụ, Kỹ năng & Phương pháp',
        projectTagsPlaceholder: 'Ví dụ: SAP, Lean Six Sigma, Power BI, Đàm phán hợp đồng...',
        projectBulletPlaceholder: 'Ví dụ: Tối ưu quy trình phê duyệt mua hàng qua 4 chi nhánh, rút ngắn 35% thời gian...',
        skillCategoryPlaceholder: 'Ví dụ: Quản trị & Phân tích dữ liệu',
        skillToolsPlaceholder: 'Ví dụ: Quản lý dự án, Excel nâng cao, Power BI, KPI...',
        sectionHeadings: {
          projects: 'Dự án & Sáng kiến tiêu biểu',
          skills: 'Năng lực cốt lõi & Kỹ năng',
        },
      },
    },
  },

  business: {
    id: 'business',
    defaultTemplateId: 'executive-serif',
    sectionOrder: [
      'summary',
      'experience',
      'projects',
      'education',
      'skills',
      'languages',
      'certifications',
      'awards',
      'volunteer',
      'interests',
      'references',
    ],
    suggestedNetworks: [
      'LinkedIn',
      'Portfolio',
      'Substack',
      'Medium',
      'YouTube',
      'TikTok',
      'X / Twitter',
      'Website',
    ],
    copy: {
      en: {
        label: 'Business, Finance, Marketing & Sales',
        shortLabel: 'Business & Marketing',
        description: 'Revenue, ROI, campaign impact, and financial/commercial credentials prioritized.',
        headlinePlaceholder: 'e.g. Growth Marketing Manager | B2B SaaS & Performance',
        summaryPlaceholder: 'e.g. Revenue-focused Growth Marketer with 7+ years scaling multi-channel acquisition, managing $1.8M annual ad spend, and lifting pipeline ROI by 3.2x...',
        atsTipBody: 'Emphasize commercial KPIs: revenue growth (%), ARR/GMV, ROAS, CAC/LTV, budget managed, client retention, or audit accuracy.',
        projectSectionTitle: 'Key Campaigns & Commercial Deals',
        projectNameLabel: 'Campaign / Deal / Initiative',
        projectNamePlaceholder: 'e.g. Q4 APAC Omnichannel Product Launch',
        projectTagsLabel: 'Channels, Tools & KPIs',
        projectTagsPlaceholder: 'e.g. HubSpot, Google Ads, Financial Modeling, SQL, SEO...',
        projectBulletPlaceholder: 'e.g. Generated $2.4M qualified pipeline at 4.1x ROAS across LinkedIn and paid search...',
        skillCategoryPlaceholder: 'e.g. Financial Analysis & Growth',
        skillToolsPlaceholder: 'e.g. P&L Management, Bloomberg, HubSpot, GA4, Salesforce...',
        sectionHeadings: {
          summary: 'Executive Summary',
          experience: 'Professional Experience',
          projects: 'Key Campaigns & Initiatives',
          skills: 'Core Competencies',
        },
      },
      vi: {
        label: 'Kinh doanh, Tài chính, Marketing & Sales',
        shortLabel: 'Kinh doanh & Marketing',
        description: 'Ưu tiên doanh số, ROI, chiến dịch tăng trưởng, chứng chỉ tài chính (CFA/ACCA) và ngoại ngữ.',
        headlinePlaceholder: 'Ví dụ: Trưởng phòng Marketing Tăng trưởng | Thương mại điện tử & B2B',
        summaryPlaceholder: 'Ví dụ: Chuyên gia Marketing Tăng trưởng với 7 năm kinh nghiệm vận hành ngân sách quảng cáo 15 tỷ VNĐ/năm, tăng 3.2x ROAS và mở rộng thị phần...',
        atsTipBody: 'Nhấn mạnh các chỉ số thương mại cụ thể: tăng trưởng doanh thu (%), ROAS, tỷ lệ chuyển đổi, ngân sách quản lý, số lượng khách hàng doanh nghiệp.',
        projectSectionTitle: 'Chiến dịch & Thương vụ tiêu biểu',
        projectNameLabel: 'Tên chiến dịch / Thương vụ',
        projectNamePlaceholder: 'Ví dụ: Chiến dịch ra mắt sản phẩm mới đa kênh Quý 4',
        projectTagsLabel: 'Kênh triển khai, Công cụ & KPI',
        projectTagsPlaceholder: 'Ví dụ: Google Ads, HubSpot, Dự phóng tài chính, CRM, SEO...',
        projectBulletPlaceholder: 'Ví dụ: Triển khai chiến dịch mang về 12.000 khách hàng tiềm năng, tăng 48% doanh thu thuần với ROAS 4.2x...',
        skillCategoryPlaceholder: 'Ví dụ: Phân tích Tài chính & Tăng trưởng',
        skillToolsPlaceholder: 'Ví dụ: Quản lý P&L, Salesforce, GA4, Đàm phán B2B...',
        sectionHeadings: {
          summary: 'Tóm tắt năng lực quản lý',
          experience: 'Kinh nghiệm chuyên môn',
          projects: 'Chiến dịch & Dự án trọng điểm',
          skills: 'Năng lực chuyên môn',
        },
      },
    },
  },

  creative: {
    id: 'creative',
    defaultTemplateId: 'modern-split',
    sectionOrder: [
      'summary',
      'projects',
      'experience',
      'skills',
      'awards',
      'education',
      'languages',
      'certifications',
      'volunteer',
      'interests',
      'references',
    ],
    suggestedNetworks: [
      'Behance',
      'Dribbble',
      'Portfolio',
      'Figma',
      'LinkedIn',
      'ArtStation',
      'Instagram',
      'YouTube',
      'Pinterest',
    ],
    copy: {
      en: {
        label: 'Design, Product, Media & Architecture',
        shortLabel: 'Design & Creative',
        description: 'Highlights portfolio case studies, design systems, user research impact, and creative awards.',
        headlinePlaceholder: 'e.g. Senior Product Designer | Design Systems & B2C Mobile',
        summaryPlaceholder: 'e.g. Product Designer with 6+ years crafting accessible mobile experiences and multi-brand design systems, improving checkout conversion by 28%...',
        atsTipBody: 'Pair your portfolio link in Personal Details with Behance/Dribbble in Profiles, and back every case study with user/conversion metrics.',
        projectSectionTitle: 'Selected Case Studies & Works',
        projectNameLabel: 'Case Study / Project Title',
        projectNamePlaceholder: 'e.g. Fintech Mobile Checkout Redesign & Design System',
        projectTagsLabel: 'Design Tools & Deliverables',
        projectTagsPlaceholder: 'e.g. Figma, Prototyping, Usability Testing, Design Tokens, Motion...',
        projectBulletPlaceholder: 'e.g. Redesigned onboarding flow across iOS & Web, lifting activation rate from 41% to 64%...',
        skillCategoryPlaceholder: 'e.g. Product Design & Research',
        skillToolsPlaceholder: 'e.g. Figma, Design Systems, User Interviews, Adobe CC, AutoCAD...',
        sectionHeadings: {
          projects: 'Selected Case Studies',
          skills: 'Design & Creative Toolkit',
        },
      },
      vi: {
        label: 'Thiết kế, Sản phẩm, Truyền thông & Kiến trúc',
        shortLabel: 'Thiết kế & Sáng tạo',
        description: 'Đặt Case Study / Portfolio lên hàng đầu cùng bộ công cụ thiết kế và giải thưởng sáng tạo.',
        headlinePlaceholder: 'Ví dụ: Senior UI/UX Designer | Hệ thống Thiết kế & Ứng dụng Di động',
        summaryPlaceholder: 'Ví dụ: Nhà thiết kế sản phẩm với hơn 6 năm xây dựng Design System đa nền tảng và tối ưu trải nghiệm người dùng, giúp tăng 28% tỷ lệ hoàn tất thanh toán...',
        atsTipBody: 'Đặt link Portfolio chính ở Thông tin cá nhân, thêm Behance/Dribbble ở mục Mạng xã hội và bổ sung số liệu chuyển đổi người dùng cho từng Case Study.',
        projectSectionTitle: 'Case Study & Tác phẩm chọn lọc',
        projectNameLabel: 'Tên Case Study / Tác phẩm',
        projectNamePlaceholder: 'Ví dụ: Tái thiết kế luồng thanh toán Ví điện tử & Design System',
        projectTagsLabel: 'Công cụ & Hạng mục thực hiện',
        projectTagsPlaceholder: 'Ví dụ: Figma, Usability Testing, Prototyping, Adobe CC, 3Ds Max...',
        projectBulletPlaceholder: 'Ví dụ: Cải thiện tỷ lệ kích hoạt người dùng mới từ 41% lên 64% sau 3 vòng kiểm thử khả dụng...',
        skillCategoryPlaceholder: 'Ví dụ: Thiết kế Sản phẩm & Nghiên cứu UX',
        skillToolsPlaceholder: 'Ví dụ: Figma, Design Tokens, Wireframing, Adobe Creative Suite...',
        sectionHeadings: {
          projects: 'Case Study & Tác phẩm chọn lọc',
          skills: 'Công cụ & Kỹ năng sáng tạo',
        },
      },
    },
  },

  tech: {
    id: 'tech',
    defaultTemplateId: 'tech-minimal',
    sectionOrder: [
      'summary',
      'skills',
      'experience',
      'projects',
      'education',
      'certifications',
      'languages',
      'awards',
      'volunteer',
      'interests',
      'references',
    ],
    suggestedNetworks: [
      'LinkedIn',
      'GitHub',
      'GitLab',
      'Portfolio',
      'Kaggle',
      'Stack Overflow',
      'LeetCode',
      'Medium',
      'X / Twitter',
    ],
    copy: {
      en: {
        label: 'Software, Data & Engineering',
        shortLabel: 'Tech & Data',
        description: 'Optimized for software engineers, data scientists, DevOps/SRE, and technical leads.',
        headlinePlaceholder: 'e.g. Senior Backend Engineer | Go, PostgreSQL & Cloud',
        summaryPlaceholder: 'e.g. Backend Engineer with 7+ years building resilient microservices, optimizing high-volume PostgreSQL workloads, and reducing P99 latency by 45%...',
        atsTipBody: 'List your main languages and tools clearly in Skills, and describe your work with concrete numbers (traffic, speed, uptime, or cost savings).',
        projectSectionTitle: 'Technical Projects & Open Source',
        projectNameLabel: 'Project / Repository Name',
        projectNamePlaceholder: 'e.g. High-Throughput Event Router',
        projectTagsLabel: 'Tech Stack & Architecture',
        projectTagsPlaceholder: 'e.g. Go, TypeScript, PostgreSQL, Docker, Kubernetes...',
        projectBulletPlaceholder: 'e.g. Engineered zero-copy worker pool processing 120k events/sec with P99 under 8ms...',
        skillCategoryPlaceholder: 'e.g. Languages & Backend Infrastructure',
        skillToolsPlaceholder: 'e.g. Go, TypeScript, Python, PostgreSQL, Docker, AWS...',
        sectionHeadings: {
          skills: 'Technical Skills',
          projects: 'Technical Projects',
        },
      },
      vi: {
        label: 'Công nghệ thông tin, Dữ liệu & Kỹ thuật',
        shortLabel: 'CNTT & Kỹ thuật',
        description: 'Tối ưu cho Lập trình viên, Kỹ sư dữ liệu, AI/ML, DevOps/SRE và Kiến trúc sư phần mềm.',
        headlinePlaceholder: 'Ví dụ: Senior Backend Engineer | Golang, PostgreSQL & Microservices',
        summaryPlaceholder: 'Ví dụ: Kỹ sư Backend với hơn 7 năm phát triển hệ thống phân tán chịu tải cao, tối ưu truy vấn cơ sở dữ liệu và giảm 45% độ trễ P99...',
        atsTipBody: 'Đặt rõ ngôn ngữ và công cụ chủ lực ở mục Kỹ năng, đồng thời nêu kết quả công việc kèm số liệu cụ thể (tải hệ thống, tốc độ, độ ổn định hoặc chi phí tiết kiệm được).',
        projectSectionTitle: 'Dự án kỹ thuật & Mã nguồn mở',
        projectNameLabel: 'Tên dự án / Repository',
        projectNamePlaceholder: 'Ví dụ: Hệ thống định tuyến sự kiện thời gian thực',
        projectTagsLabel: 'Tech Stack & Kiến trúc',
        projectTagsPlaceholder: 'Ví dụ: Go, TypeScript, PostgreSQL, Redis, Docker...',
        projectBulletPlaceholder: 'Ví dụ: Tối ưu cơ chế xử lý bất đồng bộ đạt 120.000 sự kiện/giây với P99 dưới 8ms...',
        skillCategoryPlaceholder: 'Ví dụ: Ngôn ngữ & Hạ tầng Backend',
        skillToolsPlaceholder: 'Ví dụ: Go, TypeScript, React, PostgreSQL, Kubernetes, AWS...',
        sectionHeadings: {
          skills: 'Kỹ năng công nghệ',
          projects: 'Dự án kỹ thuật tiêu biểu',
        },
      },
    },
  },

  academic: {
    id: 'academic',
    defaultTemplateId: 'harvard-ats-clean',
    sectionOrder: [
      'summary',
      'education',
      'experience',
      'projects',
      'certifications',
      'awards',
      'languages',
      'skills',
      'volunteer',
      'references',
      'interests',
    ],
    suggestedNetworks: [
      'Google Scholar',
      'ORCID',
      'ResearchGate',
      'LinkedIn',
      'PubMed',
      'Academia.edu',
      'Website',
    ],
    copy: {
      en: {
        label: 'Healthcare, Research, Education & Legal',
        shortLabel: 'Academic & Healthcare',
        description: 'Prioritizes degrees, board licenses, clinical/teaching appointments, publications, and grants.',
        headlinePlaceholder: 'e.g. Clinical Research Fellow | Cardiology & Biostatistics',
        summaryPlaceholder: 'e.g. Board-certified clinician and researcher with 8+ years in multi-center clinical trials, 14 peer-reviewed publications, and dedicated patient care...',
        atsTipBody: 'Lead with degrees, board licensures, accreditation numbers, peer-reviewed publications, patient/student cohorts, and grant funding secured.',
        projectSectionTitle: 'Research, Publications & Clinical Studies',
        projectNameLabel: 'Publication / Study / Grant Title',
        projectNamePlaceholder: 'e.g. Multi-Center Cohort Study on Early Biomarker Detection',
        projectTagsLabel: 'Methodology, Journal & Scope',
        projectTagsPlaceholder: 'e.g. Randomized Trial, R / SPSS, IRB Compliance, Lancet...',
        projectBulletPlaceholder: 'e.g. Authored first-author study across 1,400 patients, improving diagnostic sensitivity by 19%...',
        skillCategoryPlaceholder: 'e.g. Clinical Procedures & Research Methods',
        skillToolsPlaceholder: 'e.g. Clinical Diagnostics, Biostatistics, R, Legal Drafting, Curriculum Design...',
        sectionHeadings: {
          education: 'Education & Academic Credentials',
          experience: 'Appointments & Professional Practice',
          projects: 'Publications & Research Projects',
          certifications: 'Board Licenses & Certifications',
          awards: 'Honors, Fellowships & Grants',
        },
      },
      vi: {
        label: 'Y tế, Học thuật, Giáo dục & Pháp lý',
        shortLabel: 'Học thuật & Y tế',
        description: 'Đặt Học vấn, Chứng chỉ hành nghề, Công trình nghiên cứu, Giảng dạy và Học bổng lên đầu.',
        headlinePlaceholder: 'Ví dụ: Bác sĩ Nội trú / Giảng viên Nghiên cứu Lâm sàng',
        summaryPlaceholder: 'Ví dụ: Bác sĩ chuyên khoa và nhà nghiên cứu với 8 năm kinh nghiệm điều trị lâm sàng, chủ trì 12 công trình đăng tải quốc tế và giảng dạy đại học...',
        atsTipBody: 'Ưu tiên bằng cấp chuyên sâu, chứng chỉ hành nghề, số lượng công bố khoa học (ISI/Scopus), quy mô bệnh nhân/sinh viên và đề tài nghiên cứu.',
        projectSectionTitle: 'Công trình nghiên cứu & Ấn phẩm khoa học',
        projectNameLabel: 'Tên công trình / Bài báo / Đề tài',
        projectNamePlaceholder: 'Ví dụ: Nghiên cứu đa trung tâm ứng dụng dấu ấn sinh học chẩn đoán sớm',
        projectTagsLabel: 'Phương pháp, Tạp chí & Phạm vi',
        projectTagsPlaceholder: 'Ví dụ: Nghiên cứu lâm sàng, SPSS / R, Tạp chí Y học, Luật Thương mại...',
        projectBulletPlaceholder: 'Ví dụ: Tác giả chính nghiên cứu trên 1.400 bệnh nhân, nâng độ nhạy chẩn đoán sớm thêm 19%...',
        skillCategoryPlaceholder: 'Ví dụ: Chuyên môn Lâm sàng & Phương pháp Nghiên cứu',
        skillToolsPlaceholder: 'Ví dụ: Chẩn đoán hình ảnh, Thống kê y sinh, Giảng dạy, Tư vấn pháp lý...',
        sectionHeadings: {
          education: 'Học vấn & Đào tạo chuyên khoa',
          experience: 'Quá trình công tác & Thực hành chuyên môn',
          projects: 'Công trình nghiên cứu & Ấn phẩm',
          certifications: 'Chứng chỉ hành nghề & Giấy phép',
          awards: 'Giải thưởng, Học bổng & Tài trợ nghiên cứu',
        },
      },
    },
  },
};

/** In the order in which they are offered. */
export const INDUSTRY_PRESET_IDS = Object.keys(INDUSTRY_PRESETS) as IndustryPresetId[];

export function getIndustryPreset(id?: IndustryPresetId | null): IndustryPresetDefinition {
  if (id && id in INDUSTRY_PRESETS) {
    return INDUSTRY_PRESETS[id];
  }
  return INDUSTRY_PRESETS.general;
}

export function getIndustryCopy(
  id: IndustryPresetId | undefined,
  locale: string
): IndustryCopyPack {
  const preset = getIndustryPreset(id);
  const normalized = normalizeLocale(locale);
  if (normalized === 'vi') return preset.copy.vi;
  if (normalized === 'en') return preset.copy.en;

  const override = CJK_INDUSTRY_COPY_OVERRIDES[normalized]?.[preset.id];
  if (!override) return preset.copy.en;
  return {
    ...preset.copy.en,
    ...override,
    sectionHeadings: override.sectionHeadings,
  };
}

const STANDARD_SECTION_HEADING_ALIASES: Record<ResumeSectionOrderKey, readonly string[]> = {
  summary: ['summary', 'personal details & summary', 'professional summary', 'tóm tắt'],
  experience: ['experience', 'work experience', 'professional experience'],
  education: ['education', 'học vấn'],
  skills: ['skills', 'skills & competencies', 'kỹ năng'],
  projects: ['projects', 'key projects', 'key projects & initiatives', 'dự án'],
  languages: ['languages', 'ngôn ngữ'],
  certifications: ['certifications', 'certifications & licenses', 'chứng chỉ'],
  awards: ['awards', 'awards & honors', 'giải thưởng'],
  volunteer: ['volunteer', 'volunteer experience', 'hoạt động tình nguyện'],
  interests: ['interests', 'interests & passions', 'interests & extracurriculars', 'sở thích'],
  references: ['references', 'professional references', 'người tham chiếu'],
};

const BUILT_IN_TITLES_BY_KEY: Record<ResumeSectionOrderKey, Set<string>> = (() => {
  const map = {} as Record<ResumeSectionOrderKey, Set<string>>;
  for (const key of ALL_RESUME_SECTION_KEYS) {
    const set = new Set<string>();
    for (const alias of STANDARD_SECTION_HEADING_ALIASES[key]) {
      set.add(alias.trim().toLowerCase());
    }
    for (const pack of Object.values(ALL_PDF_LABELS_BY_LOCALE)) {
      const val = pack[key];
      if (typeof val === 'string' && val.trim()) {
        set.add(val.trim().toLowerCase());
      }
    }
    for (const preset of Object.values(INDUSTRY_PRESETS)) {
      for (const copyPack of [preset.copy.en, preset.copy.vi]) {
        const val = copyPack.sectionHeadings?.[key];
        if (val?.trim()) set.add(val.trim().toLowerCase());
      }
    }
    for (const langMap of Object.values(CJK_INDUSTRY_COPY_OVERRIDES)) {
      for (const copyPack of Object.values(langMap)) {
        const val = copyPack.sectionHeadings?.[key];
        if (val?.trim()) set.add(val.trim().toLowerCase());
      }
    }
    map[key] = set;
  }
  return map;
})();

export function isBuiltInDefaultSectionTitle(
  key: ResumeSectionOrderKey,
  title: string
): boolean {
  const normalized = title.trim().toLowerCase();
  if (!normalized) return false;
  return BUILT_IN_TITLES_BY_KEY[key]?.has(normalized) ?? false;
}

export function resolveEffectiveSectionOrder(design?: DesignConfig): ResumeSectionOrderKey[] {
  const baseOrder =
    design?.sectionOrder && design.sectionOrder.length > 0
      ? design.sectionOrder
      : getIndustryPreset(design?.industry).sectionOrder;

  const seen = new Set<ResumeSectionOrderKey>();
  const merged: ResumeSectionOrderKey[] = [];
  for (const key of baseOrder) {
    if (ALL_RESUME_SECTION_KEYS.includes(key) && !seen.has(key)) {
      seen.add(key);
      merged.push(key);
    }
  }
  for (const key of ALL_RESUME_SECTION_KEYS) {
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(key);
    }
  }
  return merged;
}

export function resolveSectionHeading(
  key: ResumeSectionOrderKey,
  design: DesignConfig | undefined,
  defaultTranslatedLabel: string,
  locale: string
): string {
  const custom = design?.sectionTitles?.[key]?.trim();
  if (custom && !isBuiltInDefaultSectionTitle(key, custom)) {
    return custom;
  }

  if (design?.industry) {
    const presetHeading = getIndustryCopy(design.industry, locale).sectionHeadings?.[key];
    if (presetHeading) return presetHeading;
  }
  return defaultTranslatedLabel;
}

function extractHandleFromUrl(url: string): string {
  const clean = url.trim().replace(/\/+$/, '');
  const parts = clean.split('/').filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1].replace(/^@/, '') : '';
}

/**
 * Auto-migrates legacy `personalInfo.linkedin` and `personalInfo.github` URLs into `profiles[]`
 * without creating duplicates, clearing the deprecated fields so links never print twice.
 */
export function normalizeLegacyPersonalLinks(cv: CvDetail): CvDetail {
  const { linkedin, github } = cv.content.personalInfo;
  if (!linkedin?.trim() && !github?.trim()) {
    return cv;
  }

  const existingProfiles: ProfileEntry[] = [...(cv.content.profiles || [])];
  const existingKeys = new Set(
    existingProfiles
      .flatMap((p) => [p.url ? normalizeUrlKey(p.url) : '', p.network.toLowerCase() + ':' + (p.username || '').toLowerCase()])
      .filter(Boolean)
  );

  const tryMigrate = (network: string, rawUrl?: string) => {
    const trimmed = rawUrl?.trim();
    if (!trimmed) return;
    const urlKey = normalizeUrlKey(trimmed);
    const username = extractHandleFromUrl(trimmed);
    const netUserKey = `${network.toLowerCase()}:${username.toLowerCase()}`;
    if (existingKeys.has(urlKey) || (username && existingKeys.has(netUserKey))) {
      return;
    }
    existingKeys.add(urlKey);
    if (username) existingKeys.add(netUserKey);
    existingProfiles.push({
      id: crypto.randomUUID(),
      network,
      username,
      url: trimmed.startsWith('http') ? trimmed : `https://${trimmed}`,
      hidden: false,
    });
  };

  tryMigrate('LinkedIn', linkedin);
  tryMigrate('GitHub', github);

  return {
    ...cv,
    content: {
      ...cv.content,
      personalInfo: {
        ...cv.content.personalInfo,
        linkedin: '',
        github: '',
      },
      profiles: existingProfiles,
    },
  };
}

/** Header contacts as plain strings, in the order existing templates use. */
export function buildUniqueHeaderContacts(content: CvContent, labels?: ResumePdfLabels): string[] {
  return buildContactItems(content, labels ?? {}, 'legacy').map((item) => item.value);
}
