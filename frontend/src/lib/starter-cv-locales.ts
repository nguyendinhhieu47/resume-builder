import type { CvContent, IndustryPresetId } from '@/contracts/cv.contract';
import type { AppLocale } from '../i18n/locales.ts';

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
