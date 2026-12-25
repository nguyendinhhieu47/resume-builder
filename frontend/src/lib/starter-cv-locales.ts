import type {
  CvContent,
  IndustryPresetId,
} from '@/contracts/cv.contract';
import type { AppLocale } from '../i18n/locales.ts';
import type { IndustryCopyPack } from './resume-presets.ts';

export const CJK_INDUSTRY_COPY_OVERRIDES: Record<
  'zh-CN' | 'zh-TW' | 'ja' | 'ko',
  Record<IndustryPresetId, Partial<IndustryCopyPack>>
> = {
  'zh-CN': {
    general: {
      label: '通用 / 行政与运营',
      shortLabel: '通用',
      description: '适合运营、人力资源、供应链及跨部门协作岗位的均衡排版。',
      headlinePlaceholder: '例如：高级运营经理 | 流程优化与供应链管理',
      summaryPlaceholder: '例如：拥有6年以上运营管理经验，优化跨部门流程使交付周期缩短35%，管理30人团队...',
      atsTipBody: '保持简介精炼（35–80字），突出工作年限、核心专业领域与1–2项可量化成果（%、金额、人数或效率提升）。',
      projectSectionTitle: '核心项目与成果',
      projectNameLabel: '项目 / 计划名称',
      projectTagsLabel: '工具、技能与方法',
      sectionHeadings: { projects: '核心项目与成果', skills: '专业技能' },
    },
    tech: {
      label: '软件工程 / 数据与云计算',
      shortLabel: '科技',
      description: '面向后端、全栈、AI/数据及系统工程师的技术向排版。',
      headlinePlaceholder: '例如：高级后端工程师 | Go, TypeScript & 分布式系统',
      summaryPlaceholder: '例如：7年分布式系统研发经验，主导高并发微服务架构，支撑12万QPS并降低35%云成本...',
      atsTipBody: '每条经历以动词开头并包含量化指标，明确列出技术栈与系统规模（QPS、延迟、可用性）。',
      projectSectionTitle: '技术项目经历',
      projectNameLabel: '项目名称',
      projectTagsLabel: '技术栈',
      sectionHeadings: { projects: '技术项目经历', skills: '技术栈与工具' },
    },
    business: {
      label: '商业 / 金融、市场与销售',
      shortLabel: '商业',
      description: '面向增长营销、商业分析、金融与大客户销售的业绩导向排版。',
      headlinePlaceholder: '例如：增长营销经理 | B2B SaaS 与全渠道营收增长',
      summaryPlaceholder: '例如：6年B2B与电商增长经验，管理千万级投放预算，实现年度营收增长68%...',
      atsTipBody: '突出收入贡献、ROI/ROAS、转化率、客单价或预算管理规模。',
      projectSectionTitle: '重点商业项目与营销活动',
      projectNameLabel: '商业项目 / 活动名称',
      projectTagsLabel: '商业工具与渠道',
      sectionHeadings: {
        summary: '高管简介',
        experience: '职业经历',
        projects: '重点商业项目与营销活动',
        skills: '核心商业能力',
      },
    },
    creative: {
      label: '设计 / 产品与创意媒体',
      shortLabel: '设计',
      description: '突出作品集链接、设计系统与用户体验指标的设计类排版。',
      headlinePlaceholder: '例如：资深产品设计师 | 设计系统与移动端体验',
      summaryPlaceholder: '例如：6年产品与UX设计经验，搭建跨品牌设计规范并推动结账转化率提升31%...',
      atsTipBody: '附上在线作品集链接，并用可用性测试、留存率或转化率变化来证明设计价值。',
      projectSectionTitle: '精选设计案例与作品',
      projectNameLabel: '案例 / 作品名称',
      projectTagsLabel: '设计工具与方法',
      sectionHeadings: { projects: '精选设计案例与作品', skills: '设计工具与研究方法' },
    },
    academic: {
      label: '学术 / 医疗、科研与教育',
      shortLabel: '学术',
      description: '教育背景置顶，适合临床医学、高校科研、发表论文与教学岗位。',
      headlinePlaceholder: '例如：主治医师 / 临床研究员 | 内科学',
      summaryPlaceholder: '例如：7年三甲医院临床与队列研究经验，发表SCI论文11篇，指导45名规培医师...',
      atsTipBody: '优先展示学历、执业资格、学术发表（ORCID/DOI）及研究经费规模。',
      projectSectionTitle: '科研课题与学术发表',
      projectNameLabel: '课题 / 发表名称',
      projectTagsLabel: '研究方法与工具',
      sectionHeadings: {
        education: '教育背景与学术资历',
        experience: '科研与临床工作经历',
        projects: '科研课题与学术发表',
        certifications: '执业资格与专业证书',
        awards: '荣誉奖项与科研基金',
        skills: '临床与科研能力',
      },
    },
  },
  'zh-TW': {
    general: {
      label: '通用 / 企業營運與管理',
      shortLabel: '通用',
      description: '適合營運管理、人資、採購與跨部門專案協調職缺的均衡版面。',
      headlinePlaceholder: '例如：資深營運經理 | 流程優化與專案管理',
      summaryPlaceholder: '例如：具備6年以上營運管理經驗，優化跨部門流程縮短35%交期並帶領30人團隊...',
      atsTipBody: '簡介建議精簡（35–80字），明確列出年資、核心專長及1–2項可量化績效。',
      projectSectionTitle: '關鍵專案與成果',
      projectNameLabel: '專案 / 計畫名稱',
      projectTagsLabel: '工具、技能與方法',
      sectionHeadings: { projects: '關鍵專案與成果', skills: '核心能力與技能' },
    },
    tech: {
      label: '軟體工程 / 數據與雲端架構',
      shortLabel: '科技',
      description: '適合後端、全端、資料科學與雲端系統工程師的技術履歷版面。',
      headlinePlaceholder: '例如：資深全端工程師 | Go, TypeScript & 雲端架構',
      summaryPlaceholder: '例如：7年雲端與分散式系統開發經驗，支撐12萬RPS並降低35%基礎設施成本...',
      atsTipBody: '每條經歷以行動動詞開頭並搭配量化指標（延遲、可用率、併發量）。',
      projectSectionTitle: '技術專案經歷',
      projectNameLabel: '專案名稱',
      projectTagsLabel: '技術堆疊',
      sectionHeadings: { projects: '技術專案經歷', skills: '技術堆疊與工具' },
    },
    business: {
      label: '商業 / 金融、行銷與業務',
      shortLabel: '商業',
      description: '針對成長行銷、財務分析與B2B商務開發設計的業績導向版面。',
      headlinePlaceholder: '例如：成長行銷經理 | B2B SaaS 與全通路營收',
      summaryPlaceholder: '例如：6年B2B行銷與商務拓展經驗，提升68%合格商機並優化ROAS至4.3倍...',
      atsTipBody: '以營收成長、ROAS、轉換率與預算規模展現商業影響力。',
      projectSectionTitle: '重點行銷專案與商務成果',
      projectNameLabel: '商業專案 / 活動名稱',
      projectTagsLabel: '工具與管道',
      sectionHeadings: {
        summary: '高階主管簡介',
        experience: '專業經歷',
        projects: '重點行銷專案與商務成果',
        skills: '核心商業能力',
      },
    },
    creative: {
      label: '設計 / 產品設計與創意媒體',
      shortLabel: '設計',
      description: '凸顯作品集連結、Design System 與使用者體驗成效的設計版面。',
      headlinePlaceholder: '例如：資深產品設計師 | 設計系統與行動端體驗',
      summaryPlaceholder: '例如：6年產品設計與UX研究經驗，建立跨產品元件庫並提升31%結帳完成率...',
      atsTipBody: '務必附上作品集連結，並以易用性測試或轉換率成果佐證設計決策。',
      projectSectionTitle: '精選設計案例與作品',
      projectNameLabel: '案例 / 作品名稱',
      projectTagsLabel: '設計工具與方法',
      sectionHeadings: { projects: '精選設計案例與作品', skills: '設計與研究專長' },
    },
    academic: {
      label: '學術 / 醫療、研究與教育',
      shortLabel: '學術',
      description: '將學歷與研究經歷置於頂端，適合醫療、科研與教職申請。',
      headlinePlaceholder: '例如：臨床研究員 / 主治醫師 | 內科學',
      summaryPlaceholder: '例如：7年臨床診療與流行病學研究經驗，發表11篇同儕審查論文並指導45位住院醫師...',
      atsTipBody: '優先呈現學位、專科執照、論文發表與研究計畫主持人經歷。',
      projectSectionTitle: '研究計畫與學術發表',
      projectNameLabel: '研究 / 發表名稱',
      projectTagsLabel: '研究方法與工具',
      sectionHeadings: {
        education: '學歷與學術資歷',
        experience: '學術與臨床經歷',
        projects: '研究計畫與學術發表',
        certifications: '執業證照與專業資格',
        awards: '榮譽獎項與研究補助',
        skills: '臨床與研究能力',
      },
    },
  },
  ja: {
    general: {
      label: '総合職 / 企画・管理・オペレーション',
      shortLabel: '総合職',
      description: '事業企画、人事、サプライチェーン、プロジェクト推進向けのバランス型レイアウト。',
      headlinePlaceholder: '例：プロジェクトマネージャー | 業務プロセス改善・ベンダー統括',
      summaryPlaceholder: '例：6年以上の業務改善・プロジェクト推進経験を持ち、部門間リードタイムを35%短縮...',
      atsTipBody: '職務要約は簡潔に（100〜200文字程度）、経験年数・専門領域・定量的成果（%、金額、人数）を明記してください。',
      projectSectionTitle: '主要プロジェクト・実績',
      projectNameLabel: 'プロジェクト名',
      projectTagsLabel: '使用ツール・手法',
      sectionHeadings: { projects: '主要プロジェクト・実績', skills: '保有スキル・資格' },
    },
    tech: {
      label: 'ITエンジニア / 開発・データ・クラウド',
      shortLabel: 'IT・技術',
      description: 'バックエンド、フロントエンド、SRE、データエンジニア向けの技術重視レイアウト。',
      headlinePlaceholder: '例：シニアバックエンドエンジニア | Go, TypeScript & AWS',
      summaryPlaceholder: '例：7年以上の分散システム設計・開発経験。秒間12万リクエストのAPI基盤を構築し、P95遅延を42%削減...',
      atsTipBody: '開発規模・担当工程（要件定義〜運用）・技術スタック・パフォーマンス改善値を具体的に記述してください。',
      projectSectionTitle: '開発プロジェクト実績',
      projectNameLabel: 'プロジェクト / システム名',
      projectTagsLabel: '使用技術・環境',
      sectionHeadings: { projects: '開発プロジェクト実績', skills: '技術スタック・言語' },
    },
    business: {
      label: 'ビジネス / 営業・マーケティング・財務',
      shortLabel: 'ビジネス',
      description: '法人営業、デジタルマーケティング、事業開発・財務向けの成果重視レイアウト。',
      headlinePlaceholder: '例：グロースマーケティングマネージャー | B2B SaaS・売上拡大',
      summaryPlaceholder: '例：APAC領域で6年以上のB2Bマーケティング経験。年間広告予算を最適化し新規ARRを68%拡大...',
      atsTipBody: '売上貢献額、ROAS、獲得単価（CAC）、商談化率などのKPI数値を先頭に示すと効果的です。',
      projectSectionTitle: '主要施策・キャンペーン実績',
      projectNameLabel: '施策 / キャンペーン名',
      projectTagsLabel: '活用ツール・チャネル',
      sectionHeadings: {
        summary: '職務要約・エグゼクティブサマリー',
        experience: '職務経歴',
        projects: '主要施策・キャンペーン実績',
        skills: 'ビジネススキル・専門知識',
      },
    },
    creative: {
      label: 'デザイン / UI・UX・クリエイティブ',
      shortLabel: 'デザイン',
      description: 'ポートフォリオURLやデザインシステム、ユーザー体験改善の成果を際立たせる構成。',
      headlinePlaceholder: '例：シニアプロダクトデザイナー | デザインシステム & モバイルUX',
      summaryPlaceholder: '例：6年以上のUI/UX設計経験。デザインシステムの導入により開発引き継ぎ工数を40%削減...',
      atsTipBody: 'ポートフォリオのURLを必ず記載し、ユーザビリティテストやCVR向上などの定量的成果を添えてください。',
      projectSectionTitle: 'デザイン実績・ポートフォリオ',
      projectNameLabel: '作品 / ケーススタディ名',
      projectTagsLabel: 'デザインツール・手法',
      sectionHeadings: { projects: 'デザイン実績・ポートフォリオ', skills: 'デザイン・リサーチスキル' },
    },
    academic: {
      label: '研究・医療・教育（アカデミック）',
      shortLabel: '学術・医療',
      description: '学歴・資格・研究業績を上位に配置した、医療・大学研究・教育職向けレイアウト。',
      headlinePlaceholder: '例：臨床研究員・医師 | 内科・疫学研究',
      summaryPlaceholder: '例：7年以上の臨床診療および多施設共同研究に従事。査読付き論文11本を発表...',
      atsTipBody: '最終学歴、医師・専門資格、査読付き論文（ORCID）、研究助成実績を上位に明記してください。',
      projectSectionTitle: '研究課題・論文実績',
      projectNameLabel: '研究テーマ / 論文タイトル',
      projectTagsLabel: '研究手法・解析ツール',
      sectionHeadings: {
        education: '学歴・学位',
        experience: '研究・臨床・教育経歴',
        projects: '研究課題・論文実績',
        certifications: '免許・専門資格',
        awards: '受賞歴・研究助成',
        skills: '臨床・研究スキル',
      },
    },
  },
  ko: {
    general: {
      label: '일반 / 경영지원·운영·기획',
      shortLabel: '일반·기획',
      description: '운영, 인사, 구매, 전략 기획 및 유관 부서 협업 직무에 맞춘 균형 잡힌 레이아웃.',
      headlinePlaceholder: '예: 시니어 운영 매니저 | 프로세스 최적화 및 프로젝트 리딩',
      summaryPlaceholder: '예: 6년 이상의 운영 및 프로젝트 관리 경력을 바탕으로 부서 간 리드타임을 35% 단축하고 연간 비용을 22% 절감...',
      atsTipBody: '직무 요약은 핵심 경력 연수, 전문 분야, 대표 정량 성과(%, 매출, 인원, 시간 단축)를 포함해 3~4문장으로 작성하세요.',
      projectSectionTitle: '핵심 프로젝트 및 성과',
      projectNameLabel: '프로젝트 / 이니셔티브명',
      projectTagsLabel: '활용 도구 및 방법론',
      sectionHeadings: { projects: '핵심 프로젝트 및 성과', skills: '핵심 역량 및 스킬' },
    },
    tech: {
      label: 'IT·개발 / 백엔드·데이터·클라우드',
      shortLabel: '개발·IT',
      description: '소프트웨어 엔지니어, 데이터, DevOps 직무를 위해 기술 스택과 아키텍처 성과를 강조한 레이아웃.',
      headlinePlaceholder: '예: 시니어 백엔드 엔지니어 | Go, TypeScript & 클라우드 아키텍처',
      summaryPlaceholder: '예: 7년 이상의 대규모 분산 API 설계 및 운영 경력. 초당 12만 요청을 처리하고 P95 응답 지연을 42% 개선...',
      atsTipBody: '구현 기술과 시스템 규모(트래픽, 가용성, 레이턴시 개선 수치)를 수치로 명확히 작성하세요.',
      projectSectionTitle: '주요 개발 프로젝트',
      projectNameLabel: '프로젝트 / 시스템명',
      projectTagsLabel: '기술 스택',
      sectionHeadings: { projects: '주요 개발 프로젝트', skills: '보유 기술 스택' },
    },
    business: {
      label: '비즈니스 / 마케팅·재무·영업',
      shortLabel: '비즈니스',
      description: '그로스 마케팅, 재무 분석, B2B 세일즈 직무를 위해 매출과 ROI 지표를 전면 배치한 레이아웃.',
      headlinePlaceholder: '예: 그로스 마케팅 매니저 | B2B SaaS 및 매출 성장 전략',
      summaryPlaceholder: '예: APAC 시장에서 6년간 B2B 마케팅을 총괄하며 ROAS를 4.3배로 개선하고 신규 파이프라인을 68% 성장...',
      atsTipBody: '매출 기여, ROAS, CAC 절감, 영업 전환율 등 비즈니스 KPI 수치를 강조하세요.',
      projectSectionTitle: '주요 캠페인 및 사업 성과',
      projectNameLabel: '캠페인 / 프로젝트명',
      projectTagsLabel: '비즈니스 도구 및 채널',
      sectionHeadings: {
        summary: '핵심 직무 요약',
        experience: '주요 경력 사항',
        projects: '주요 캠페인 및 사업 성과',
        skills: '비즈니스 핵심 역량',
      },
    },
    creative: {
      label: '디자인 / 프로덕트·UX·크리에이티브',
      shortLabel: '디자인',
      description: '포트폴리오 링크와 디자인 시스템, 사용자 경험 개선 수치를 돋보이게 하는 레이아웃.',
      headlinePlaceholder: '예: 시니어 프로덕트 디자이너 | 디자인 시스템 & 모바일 UX',
      summaryPlaceholder: '예: 6년 이상의 프로덕트 디자인 경력. 통합 디자인 시스템 구축으로 개발 핸드오프 시간을 40% 단축...',
      atsTipBody: '포트폴리오 URL과 함께 사용성 테스트 결과 및 전환율 개선 수치를 반드시 포함하세요.',
      projectSectionTitle: '대표 디자인 케이스 스터디',
      projectNameLabel: '케이스 스터디 / 작품명',
      projectTagsLabel: '디자인 툴 및 방법론',
      sectionHeadings: { projects: '대표 디자인 케이스 스터디', skills: '디자인·리서치 역량' },
    },
    academic: {
      label: '학술 / 의료·연구·교육',
      shortLabel: '학술·의료',
      description: '학력, 자격 면허, 연구 논문 및 교육 경력을 최상단에 배치한 전문직 레이아웃.',
      headlinePlaceholder: '예: 임상 연구원 · 내과 전문의 | 역학 및 임상시험',
      summaryPlaceholder: '예: 7년 이상의 대학병원 임상 진료 및 코호트 연구 경력. SCI급 논문 11편 게재 및 전공의 45명 지도...',
      atsTipBody: '학위, 전문 자격증, 논문 실적(ORCID), 연구 과제 수행 내역을 우선적으로 배치하세요.',
      projectSectionTitle: '연구 과제 및 논문 실적',
      projectNameLabel: '연구 과제 / 논문명',
      projectTagsLabel: '연구 기법 및 분석 도구',
      sectionHeadings: {
        education: '학력 및 학위',
        experience: '연구·임상·강의 경력',
        projects: '연구 과제 및 논문 실적',
        certifications: '면허 및 전문 자격증',
        awards: '수상 내역 및 연구비 수혜',
        skills: '임상 및 연구 역량',
      },
    },
  },
};

export function createLocalizedStarterContent(
  industry: IndustryPresetId,
  lang: Exclude<AppLocale, 'en'>
): { title: string; content: CvContent } {
  if (lang === 'vi') {
    if (industry === 'tech') {
      return {
        title: 'CV Kỹ sư Phần mềm Cao cấp',
        content: {
          personalInfo: {
            fullName: 'Thạch Sanh',
            title: 'Kỹ sư Phần mềm Cao cấp | Go, TypeScript & Hệ thống Phân tán',
            email: 'thach.sanh@example.com',
            phone: '+84 908 123 456',
            location: 'TP. Hồ Chí Minh, Việt Nam',
            website: 'https://thach-sanh.example.com',
            summary:
              'Kỹ sư phần mềm với hơn 6 năm kinh nghiệm thiết kế API chịu tải cao và nền tảng web hiện đại. Từng tối ưu hệ thống xử lý 80.000 RPS với độ sẵn sàng 99,99% và giảm 35% chi phí hạ tầng cloud.',
          },
          profiles: [
            { id: crypto.randomUUID(), network: 'GitHub', username: 'thach-sanh-example', url: 'https://github.com/thach-sanh-example', hidden: false },
            { id: crypto.randomUUID(), network: 'LinkedIn', username: 'thach-sanh-example', url: 'https://linkedin.com/in/thach-sanh-example', hidden: false },
          ],
          skills: [
            { id: crypto.randomUUID(), name: 'Backend & Cloud', category: 'Engineering', keywords: ['Go', 'TypeScript', 'Next.js', 'PostgreSQL', 'Docker', 'AWS'], hidden: false },
          ],
          experience: [
            {
              id: crypto.randomUUID(),
              company: 'VinaCloud Tech',
              position: 'Senior Backend Engineer',
              location: 'TP. Hồ Chí Minh',
              startDate: '2022-04',
              endDate: null,
              isCurrentRole: true,
              hidden: false,
              highlights: [
                'Thiết kế và triển khai dịch vụ Go + PostgreSQL phục vụ 80.000 yêu cầu/giây với SLA 99,99%.',
                'Giảm 42% độ trễ P95 nhờ tối ưu truy vấn và cơ chế Redis caching.',
              ],
            },
          ],
          projects: [
            {
              id: crypto.randomUUID(),
              name: 'Nền tảng tạo CV chuẩn ATS & PDF WASM',
              description: 'Trình biên dịch PDF ngay trên trình duyệt với xem trước thời gian thực.',
              url: 'https://github.com/thach-sanh-example/ezcv',
              technologies: ['TypeScript', 'Next.js', 'Rust WASM'],
              highlights: ['Rút ngắn thời gian xuất PDF xuống dưới 30ms không cần render trên server.'],
              hidden: false,
            },
          ],
          education: [
            { id: crypto.randomUUID(), institution: 'Đại học Bách khoa TP.HCM', degree: 'Kỹ sư Khoa học Máy tính', field: 'Hệ thống thông tin', startDate: '2015-09', endDate: '2019-06', gpa: '3.7 / 4.0', highlights: [], hidden: false },
          ],
          languages: [
            { id: crypto.randomUUID(), language: 'Tiếng Việt', fluency: 'native', certification: '', hidden: false },
            { id: crypto.randomUUID(), language: 'Tiếng Anh', fluency: 'fluent', certification: 'IELTS 7.5', hidden: false },
          ],
          certifications: [], awards: [], interests: [], volunteer: [], references: [],
        },
      };
    }

    return {
      title: 'CV Chuyên viên Vận hành & Dự án',
      content: {
        personalInfo: {
          fullName: 'Mai An Tiêm',
          title: 'Trưởng nhóm Vận hành & Quản lý Dự án',
          email: 'an.tiem@example.com',
          phone: '+84 912 345 678',
          location: 'Hà Nội, Việt Nam',
          website: 'https://an-tiem.example.com',
          summary:
            'Chuyên gia Quản trị Vận hành với hơn 6 năm dẫn dắt các dự án liên phòng ban, tối ưu ngân sách nhà cung cấp 2,5 triệu USD và nâng tỷ lệ giao hàng đúng hạn lên 97%.',
        },
        profiles: [
          { id: crypto.randomUUID(), network: 'LinkedIn', username: 'an-tiem-example', url: 'https://linkedin.com/in/an-tiem-example', hidden: false },
        ],
        experience: [
          {
            id: crypto.randomUUID(),
            company: 'Tập đoàn Thương mại Á Châu',
            position: 'Trưởng nhóm Vận hành',
            location: 'Hà Nội',
            startDate: '2022-01',
            endDate: null,
            isCurrentRole: true,
            hidden: false,
            highlights: [
              'Tối ưu quy trình phê duyệt mua hàng tại 5 chi nhánh, rút ngắn 35% thời gian xử lý và tiết kiệm 320.000 USD/năm.',
              'Quản lý hiệu suất và SLA cho hơn 25 đối tác cung ứng chiến lược.',
            ],
          },
        ],
        education: [
          { id: crypto.randomUUID(), institution: 'Đại học Ngoại thương', degree: 'Cử nhân Kinh tế Đối ngoại', field: 'Quản trị Vận hành', startDate: '2015-09', endDate: '2019-06', gpa: '3.75 / 4.0', highlights: [], hidden: false },
        ],
        skills: [
          { id: crypto.randomUUID(), name: 'Năng lực cốt lõi', category: 'Operations', keywords: ['Quản lý dự án', 'Tối ưu quy trình', 'SAP ERP', 'Power BI', 'Đàm phán SLA'], hidden: false },
        ],
        projects: [
          {
            id: crypto.randomUUID(),
            name: 'Chuẩn hóa quy trình SLA nhà cung cấp toàn quốc',
            description: 'Đồng bộ hóa hợp đồng và bảng điểm đánh giá KPI tại 3 miền.',
            url: '',
            technologies: ['Operations', 'Vendor SLA', 'Power BI'],
            highlights: ['Giảm 19% chi phí vận hành thường niên và nâng tỷ lệ đạt SLA từ 84% lên 97%.'],
            hidden: false,
          },
        ],
        languages: [
          { id: crypto.randomUUID(), language: 'Tiếng Việt', fluency: 'native', certification: '', hidden: false },
          { id: crypto.randomUUID(), language: 'Tiếng Anh', fluency: 'fluent', certification: 'TOEIC 890', hidden: false },
        ],
        certifications: [], awards: [], interests: [], volunteer: [], references: [],
      },
    };
  }

  if (lang === 'ja') {
    const isTech = industry === 'tech';
    return {
      title: isTech ? '職務経歴書（ITエンジニア）' : '職務経歴書（ビジネス・総合職）',
      content: {
        personalInfo: {
          fullName: 'エイダ・ラブレス',
          title: isTech
            ? 'シニアソフトウェアエンジニア | Go・TypeScript・クラウド基盤'
            : 'プロジェクトマネージャー | 業務改善・事業推進（日本語N1）',
          email: 'ada.lovelace@example.jp',
          phone: '+81 90-1234-5678',
          location: '東京都渋谷区 / Ho Chi Minh City',
          website: 'https://ada-lovelace.example.com',
          summary: isTech
            ? 'GoおよびTypeScriptを用いた高トラフィックWebサービスの設計・開発に6年以上従事。日系IT企業とのオフショア開発においてブリッジSE・テックリードを歴任し、API遅延を42%削減した実績を有します。'
            : '日系グローバル企業にて6年以上のプロジェクト管理・業務プロセス改善に従事。部門横断チーム15名を統括し、業務リードタイムを35%短縮および年間コストを2,400万円削減しました。',
        },
        profiles: [
          { id: crypto.randomUUID(), network: 'GitHub', username: 'ada-lovelace-example', url: 'https://github.com/ada-lovelace-example', hidden: false },
          { id: crypto.randomUUID(), network: 'LinkedIn', username: 'ada-lovelace-example', url: 'https://linkedin.com/in/ada-lovelace-example', hidden: false },
        ],
        experience: [
          {
            id: crypto.randomUUID(),
            company: '株式会社Tokyo Cloud Solutions',
            position: isTech ? 'シニアバックエンドエンジニア / テックリード' : 'シニアプロジェクトマネージャー',
            location: '東京 / リモート',
            startDate: '2022-04',
            endDate: null,
            isCurrentRole: true,
            hidden: false,
            highlights: isTech
              ? [
                  '主導してGo・PostgreSQL基盤のマイクロサービスを設計し、秒間8万リクエスト・稼働率99.99%を達成。',
                  '改善施策としてRedisキャッシュとSQLチューニングを導入し、P95レスポンスタイムを42%短縮。',
                ]
              : [
                  '主導して4拠点の業務フローを標準化し、承認リードタイムを35%短縮・年間2,400万円のコスト削減を実現。',
                  '統括担当として25社以上のパートナー企業のSLA管理と四半期KPIレビューを実施。',
                ],
          },
        ],
        projects: [
          {
            id: crypto.randomUUID(),
            name: isTech ? 'リアルタイム文書生成WASMエンジン開発' : 'アジア地域ERP刷新プロジェクト',
            description: isTech
              ? 'ブラウザ完結型PDF生成・プレビュー基盤の構築。'
              : '日本本社とベトナム拠点の受発注・在庫データ統合プロジェクト。',
            url: '',
            technologies: isTech ? ['Go', 'TypeScript', 'Next.js', 'Docker'] : ['SAP ERP', 'Power BI', 'Agile'],
            highlights: [
              isTech
                ? '開発生産性を向上させ、PDFコンパイル時間を25ms以下に最適化。'
                : '導入後6ヶ月で在庫差異率を18%削減し、月次決算締めを3営業日短縮。',
            ],
            hidden: false,
          },
        ],
        education: [
          { id: crypto.randomUUID(), institution: 'ホーチミン市工科大学 (HCMUT)', degree: '学士（情報工学）', field: '情報システム', startDate: '2015-09', endDate: '2019-06', gpa: '3.7 / 4.0', highlights: [], hidden: false },
        ],
        skills: [
          {
            id: crypto.randomUUID(),
            name: isTech ? '技術スタック' : '業務・マネジメントスキル',
            category: isTech ? 'Engineering' : 'Operations',
            keywords: isTech
              ? ['Go', 'TypeScript', 'React / Next.js', 'PostgreSQL', 'AWS', 'Docker']
              : ['プロジェクト管理', '要件定義', '業務改善', 'SAP ERP', 'Power BI'],
            hidden: false,
          },
        ],
        languages: [
          { id: crypto.randomUUID(), language: '日本語', fluency: 'fluent', certification: 'JLPT N1 (165点)', hidden: false },
          { id: crypto.randomUUID(), language: '英語', fluency: 'professional', certification: 'TOEIC 860', hidden: false },
          { id: crypto.randomUUID(), language: 'ベトナム語', fluency: 'native', certification: '', hidden: false },
        ],
        certifications: [
          { id: crypto.randomUUID(), title: '日本語能力試験 (JLPT) N1', issuer: '日本国際教育支援協会', date: '2021', url: '', description: 'ビジネス上級レベル', hidden: false },
        ],
        awards: [], interests: [], volunteer: [], references: [],
      },
    };
  }

  if (lang === 'ko') {
    const isTech = industry === 'tech';
    return {
      title: isTech ? '이력서 (시니어 소프트웨어 엔지니어)' : '이력서 (프로젝트·운영 매니저)',
      content: {
        personalInfo: {
          fullName: '에이다 러브레이스',
          title: isTech
            ? '시니어 백엔드·클라우드 엔지니어 | Go · TypeScript · Kubernetes'
            : '시니어 프로젝트 및 운영 매니저 | 프로세스 혁신 (TOPIK 6급)',
          email: 'ada.lovelace@example.kr',
          phone: '+82 10-1234-5678',
          location: '서울특별시 강남구 / Ho Chi Minh City',
          website: 'https://ada-lovelace.example.com',
          summary: isTech
            ? '6년 이상의 대규모 분산 API 설계 및 클라우드 운영 경력을 보유한 소프트웨어 엔지니어입니다. 한국 IT 기업과의 협업 프로젝트를 리딩하며 트래픽 처리량을 3배 확장하고 P95 응답 지연을 42% 단축했습니다.'
            : '6년 이상의 글로벌 운영 및 프로젝트 관리 경력을 바탕으로 다부서 협업 프로세스를 표준화했습니다. 연간 벤더 비용을 22% 절감하고 납기 준수율을 97%까지 향상시켰습니다.',
        },
        profiles: [
          { id: crypto.randomUUID(), network: 'GitHub', username: 'ada-lovelace-example', url: 'https://github.com/ada-lovelace-example', hidden: false },
          { id: crypto.randomUUID(), network: 'LinkedIn', username: 'ada-lovelace-example', url: 'https://linkedin.com/in/ada-lovelace-example', hidden: false },
        ],
        experience: [
          {
            id: crypto.randomUUID(),
            company: 'SeoulTech Global Corp.',
            position: isTech ? '시니어 백엔드 엔지니어' : '운영 매니저 (PM)',
            location: '서울 / 하이브리드',
            startDate: '2022-03',
            endDate: null,
            isCurrentRole: true,
            hidden: false,
            highlights: isTech
              ? [
                  '주도적으로 Go 및 PostgreSQL 기반 마이크로서비스를 설계해 초당 8만 건의 요청을 99.99% 가용성으로 운영.',
                  '개선 프로젝트로 Redis 캐싱과 인덱스 최적화를 적용하여 API 응답 지연 시간을 42% 단축.',
                ]
              : [
                  '주도적으로 5개 지사 구매 승인 프로세스를 통합하여 처리 기간을 35% 단축하고 연간 3억원 비용 절감.',
                  '관리 담당으로서 25개 이상 파트너사의 분기별 SLA 지표 및 KPI 성과 평가 총괄.',
                ],
          },
        ],
        projects: [
          {
            id: crypto.randomUUID(),
            name: isTech ? '클라이언트 기반 초고속 PDF 렌더링 엔진' : '글로벌 공급망 ERP 통합 프로젝트',
            description: isTech ? '브라우저 내 WASM PDF 생성 및 실시간 미리보기 시스템 구축.' : '한국 본사와 베트남 생산 법인 간 실시간 발주·재고 연동 구축.',
            url: '',
            technologies: isTech ? ['Go', 'TypeScript', 'Next.js', 'PostgreSQL'] : ['SAP ERP', 'Power BI', 'SQL'],
            highlights: [
              isTech
                ? '구축 완료 후 문서 컴파일 속도를 25ms 이내로 단축하고 서버 렌더링 비용 100% 절감.'
                : '도입 후 재고 오차율을 18% 줄이고 월간 결산 리드타임을 3일 단축.',
            ],
            hidden: false,
          },
        ],
        education: [
          { id: crypto.randomUUID(), institution: '호치민 과학기술대학교 (HCMUT)', degree: '컴퓨터공학 학사', field: '소프트웨어 시스템', startDate: '2015-09', endDate: '2019-06', gpa: '3.75 / 4.0', highlights: [], hidden: false },
        ],
        skills: [
          {
            id: crypto.randomUUID(),
            name: isTech ? '핵심 기술 스택' : '핵심 직무 역량',
            category: isTech ? 'Engineering' : 'Operations',
            keywords: isTech
              ? ['Go', 'TypeScript', 'Next.js', 'PostgreSQL', 'Docker', 'AWS']
              : ['프로젝트 관리', '프로세스 혁신', 'SAP ERP', 'Power BI', '이해관계자 조율'],
            hidden: false,
          },
        ],
        languages: [
          { id: crypto.randomUUID(), language: '한국어', fluency: 'fluent', certification: 'TOPIK II 6급', hidden: false },
          { id: crypto.randomUUID(), language: '영어', fluency: 'professional', certification: 'OPIc IH', hidden: false },
          { id: crypto.randomUUID(), language: '베트남어', fluency: 'native', certification: '', hidden: false },
        ],
        certifications: [
          { id: crypto.randomUUID(), title: '한국어능력시험 (TOPIK II) 6급', issuer: '국립국제교육원', date: '2022', url: '', description: '비즈니스 원어민 수준', hidden: false },
        ],
        awards: [], interests: [], volunteer: [], references: [],
      },
    };
  }

  // zh-CN or zh-TW
  const isTw = lang === 'zh-TW';
  const isTech = industry === 'tech';
  return {
    title: isTw
      ? isTech ? '資深軟體工程師履歷' : '資深營運與專案經理履歷'
      : isTech ? '高级软件工程师简历' : '高级运营与项目经理简历',
    content: {
      personalInfo: {
        fullName: isTw ? '愛達·勒芙蕾絲' : '阿达·洛芙莱斯',
        title: isTw
          ? isTech ? '資深後端與雲端工程師 | Go · TypeScript · PostgreSQL' : '資深營運經理 | 跨部門專案管理與流程優化'
          : isTech ? '高级后端与云架构工程师 | Go · TypeScript · PostgreSQL' : '高级运营经理 | 跨部门项目管理与流程优化',
        email: 'ada.lovelace@example.com',
        phone: isTw ? '+886 912-345-678' : '+86 138-0013-8000',
        location: isTw ? '台北市信義區 / Ho Chi Minh City' : '上海市浦东新区 / Ho Chi Minh City',
        website: 'https://ada-lovelace.example.com',
        summary: isTw
          ? isTech
            ? '具備6年以上分散式系統與高併發API開發經驗，曾主導雲端微服務重構，支撐每秒8萬次請求並降低35%雲端資源成本。'
            : '具備6年以上跨國供應鏈與營運管理經驗，主導流程標準化縮短35%交期並為企業節省年度採購成本22%。'
          : isTech
            ? '具备6年以上分布式系统与高并发API研发经验，曾主导云原生微服务重构，支撑每秒8万次请求并降低35%云资源成本。'
            : '具备6年以上跨国供应链与运营管理经验，主导流程标准化缩短35%交付周期，为企业节省年度采购成本22%。',
      },
      profiles: [
        { id: crypto.randomUUID(), network: 'GitHub', username: 'ada-lovelace-example', url: 'https://github.com/ada-lovelace-example', hidden: false },
        { id: crypto.randomUUID(), network: 'LinkedIn', username: 'ada-lovelace-example', url: 'https://linkedin.com/in/ada-lovelace-example', hidden: false },
      ],
      experience: [
        {
          id: crypto.randomUUID(),
          company: isTw ? '亞太雲端科技股份有限公司' : '华东云智科技有限公司',
          position: isTw
            ? isTech ? '資深後端工程師' : '資深營運專案經理'
            : isTech ? '高级后端工程师' : '高级运营项目经理',
          location: isTw ? '台北 / 遠端' : '上海 / 混合办公',
          startDate: '2022-04',
          endDate: null,
          isCurrentRole: true,
          hidden: false,
          highlights: isTw
            ? isTech
              ? [
                  '主導 Go 與 PostgreSQL 微服務架構設計，穩定支撐 8萬 RPS 與 99.99% 系統可用率。',
                  '優化 SQL 索引與 Redis 快取策略，使 P95 接口延遲降低 42%。',
                ]
              : [
                  '主導 5 個分公司採購審批流程重構，縮短 35% 交期並節省年度成本 32萬 美元。',
                  '統籌 25 家以上核心供應商 SLA 績效考核與季度商業覆盤。',
                ]
            : isTech
              ? [
                  '主导 Go 与 PostgreSQL 微服务架构设计，稳定支撑 8万 RPS 与 99.99% 系统可用率。',
                  '优化 SQL 索引与 Redis 缓存策略，使 P95 接口延迟降低 42%。',
                ]
              : [
                  '主导 5 个分公司采购审批流程重构，缩短 35% 交付周期并节省年度成本 220万元。',
                  '统筹 25 家以上核心供应商 SLA 绩效考核与季度业务复盘。',
                ],
        },
      ],
      projects: [
        {
          id: crypto.randomUUID(),
          name: isTw
            ? isTech ? '瀏覽器端 WASM PDF 即時編譯引擎' : '亞太區 ERP 供應鏈整合專案'
            : isTech ? '浏览器端 WASM PDF 实时编译引擎' : '亚太区 ERP 供应链整合项目',
          description: isTw
            ? isTech ? '零後端開銷的高精度履歷 PDF 生成系統。' : '打通台越兩地採購與庫存數據的跨國系統專案。'
            : isTech ? '零后端开销的高精度简历 PDF 生成系统。' : '打通中越两地采购与库存数据的跨国系统项目。',
          url: '',
          technologies: isTech ? ['Go', 'TypeScript', 'Next.js', 'Rust WASM'] : ['SAP ERP', 'Power BI', 'Six Sigma'],
          highlights: [
            isTw
              ? isTech ? '實現 25ms 內本地 PDF 編譯，預覽與匯出像素級一致。' : '上線 6 個月內降低 19% 營運成本並提升 SLA 達標率至 97%。'
              : isTech ? '实现 25ms 内本地 PDF 编译，预览与导出像素级一致。' : '上线 6 个月内降低 19% 运营成本并提升 SLA 达标率至 97%。',
          ],
          hidden: false,
        },
      ],
      education: [
        {
          id: crypto.randomUUID(),
          institution: isTw ? '國立陽明交通大學 / 胡志明市百科大學' : '同济大学 / 胡志明市百科大学',
          degree: isTw ? '資訊工程學士' : '计算机科学与技术学士',
          field: isTw ? '資訊系統工程' : '计算机系统',
          startDate: '2015-09',
          endDate: '2019-06',
          gpa: '3.75 / 4.0',
          highlights: [],
          hidden: false,
        },
      ],
      skills: [
        {
          id: crypto.randomUUID(),
          name: isTw ? (isTech ? '核心技術堆疊' : '專業能力') : (isTech ? '核心技术栈' : '专业能力'),
          category: isTech ? 'Engineering' : 'Operations',
          keywords: isTech
            ? ['Go', 'TypeScript', 'Next.js', 'PostgreSQL', 'Docker', 'AWS']
            : isTw
              ? ['專案管理', '流程優化', 'SAP ERP', 'Power BI', '供應鏈談判']
              : ['项目管理', '流程优化', 'SAP ERP', 'Power BI', '供应链谈判'],
          hidden: false,
        },
      ],
      languages: [
        {
          id: crypto.randomUUID(),
          language: isTw ? '繁體中文' : '简体中文',
          fluency: 'fluent',
          certification: isTw ? 'TOCFL 精通級 (C1)' : 'HSK 6级 (260分)',
          hidden: false,
        },
        {
          id: crypto.randomUUID(),
          language: isTw ? '英文' : '英语',
          fluency: 'professional',
          certification: 'TOEIC 880',
          hidden: false,
        },
        {
          id: crypto.randomUUID(),
          language: isTw ? '越南語' : '越南语',
          fluency: 'native',
          certification: '',
          hidden: false,
        },
      ],
      certifications: [
        {
          id: crypto.randomUUID(),
          title: isTw ? '華語文能力測驗 (TOCFL) 流利精通級' : '汉语水平考试 (HSK) 六级',
          issuer: isTw ? '國家華語測驗推動工作委員會' : '孔子学院总部',
          date: '2022',
          url: '',
          description: isTw ? '商務流利溝通' : '商务流利沟通',
          hidden: false,
        },
      ],
      awards: [], interests: [], volunteer: [], references: [],
    },
  };
}
