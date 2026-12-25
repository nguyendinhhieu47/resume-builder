/**
 * @file jd-terms.ts
 * @description The words that finding a job description's keywords starts from.
 */

/** Words of a post that name no skill. */
export const JD_STOPWORDS = new Set([
  'about', 'above', 'across', 'after', 'again', 'against', 'along', 'also', 'among', 'around',
  'because', 'before', 'being', 'below', 'between', 'both', 'build', 'building', 'candidate',
  'company', 'closely', 'collaborate', 'communication', 'degree', 'deliver', 'drive', 'driving',
  'duties', 'ensure', 'environment', 'equal', 'every', 'experience', 'fast-paced', 'field',
  'first', 'focus', 'global', 'great', 'group', 'growth', 'hands-on', 'having', 'helping',
  'ideal', 'impact', 'including', 'industry', 'join', 'joining', 'knowledge', 'large', 'least',
  'level', 'looking', 'manage', 'managing', 'minimum', 'modern', 'multiple', 'must', 'needs',
  'office', 'opportunity', 'other', 'partner', 'passion', 'people', 'please', 'plus', 'position',
  'preferred', 'proven', 'qualifications', 'related', 'remote', 'required', 'requirements',
  'responsibilities', 'results', 'role', 'seeking', 'senior', 'skills', 'solve', 'solving',
  'strong', 'success', 'support', 'teams', 'their', 'there', 'these', 'those', 'through',
  'timely', 'together', 'tools', 'track', 'understanding', 'using', 'various', 'within',
  'working', 'world', 'years', 'anh', 'các', 'cho', 'chúng', 'công', 'của', 'cùng', 'được',
  'hoặc', 'khả', 'kinh', 'làm', 'liên', 'mới', 'một', 'năm', 'năng', 'nghiệm', 'người',
  'nhóm', 'những', 'phát', 'phối', 'quản', 'tham', 'theo', 'thực', 'tiếp', 'trên', 'triển',
  'trong', 'tuyển', 'ứng', 'việc', 'viên', 'với', 'yêu', 'cầu',
  // Common CJK generic JD words
  '经验', '経験', '경험', '以上', '能力', '負責', '负责', '業務', '业务', '必須', '必須',
  '歓迎', '우대', '필수', '관련', '업무', '담당', '자격', '요건', '募集', '求人',
  // Headings and phrases of Chinese, Japanese and Korean posts
  '岗位职责', '崗位職責', '工作职责', '工作職責', '工作内容', '工作內容', '职位描述', '職位描述', '任职要求', '任職要求',
  '任职资格', '任職資格', '岗位要求', '職務要求', '职位要求', '職位要求', '工作地点', '工作地點', '工作时间', '工作時間',
  '薪资福利', '薪資福利', '薪资', '薪資', '福利', '待遇', '优先', '優先', '本科', '大学', '大學', '学历', '學歷', '公司',
  '我们', '我們', '工作经验', '工作經驗', '相关经验', '相關經驗', '年以上', '熟悉', '精通', '加分', '五险一金', '招聘',
  '仕事内容', '業務内容', '応募資格', '応募', '資格', '条件', '必須条件', '歓迎条件', '必須スキル', '歓迎スキル', 'スキル',
  '勤務地', '勤務時間', '給与', '年収', '福利厚生', '正社員', '当社', '弊社', '必要', '可能', '人材', '仕事', '開発', '担当',
  'チーム', 'メンバー', '開発経験', '実務経験',
  '요구사항', '자격요건', '우대사항', '담당업무', '주요업무', '채용', '모집', '근무', '근무지', '급여', '복지', '지원', '가능',
  '가능자', '경력', '신입', '이상', '능력', '회사', '저희', '함께', '개발', '사용', '이해', '능숙', '보유', '정규직',
  // Left over from `.NET Core`
  'net', 'core',
  // Words that open a sentence and so are capitalised
  'the', 'our', 'you', 'your', 'and', 'for', 'with', 'are', 'will', 'this', 'that', 'from', 'have',
  'has', 'who', 'what', 'why', 'how', 'all', 'any', 'can', 'may', 'not', 'but', 'its', 'they', 'when',
  'where', 'well', 'work', 'job', 'new', 'team', 'offer', 'benefits', 'salary', 'apply', 'nice',
  'good', 'bonus', 'full-time', 'part-time', 'description', 'summary', 'overview',
  // Vietnamese syllables without accents, which look like capitalised English words
  'quy', 'thi', 'chi', 'cao', 'giao', 'trao', 'tham', 'ban', 'sinh', 'khi', 'hay', 'nam', 'thu',
  'nhanh', 'trung', 'tinh', 'thanh', 'linh', 'kinh', 'gia', 'lao', 'mang', 'xin',
]);

/** Skills recognised wherever they stand, in small letters too. */
export const CURATED_TERMS = [
  // Business, Finance, Marketing, Sales & Operations
  'p&l', 'financial modeling', 'ifrs', 'gaap', 'cfa', 'acca', 'cpa', 'audit', 'fp&a',
  'valuation', 'mergers', 'risk management', 'bloomberg', 'sap', 'erp', 'crm', 'salesforce',
  'hubspot', 'google ads', 'meta ads', 'seo', 'sem', 'roas', 'cac', 'ltv', 'b2b', 'b2c',
  'go-to-market', 'gtm', 'product marketing', 'brand strategy', 'content strategy',
  'supply chain', 'procurement', 'six sigma', 'lean', 'agile', 'scrum', 'okr', 'kpi',
  'power bi', 'tableau', 'excel', 'stakeholder management', 'project management', 'pmp',
  // Design, Product & Media
  'figma', 'design systems', 'wireframing', 'prototyping', 'usability testing', 'user research',
  'ui/ux', 'interaction design', 'information architecture', 'wcag', 'accessibility',
  'adobe creative suite', 'photoshop', 'illustrator', 'after effects', 'autocad', 'revit',
  'product roadmap', 'a/b testing', 'product strategy',
  // Healthcare, Academic, Education & Legal
  'clinical trials', 'patient care', 'biostatistics', 'epidemiology', 'spss', 'hipaa', 'gcp',
  'electronic health records', 'ehr', 'diagnostics', 'curriculum design', 'pedagogy',
  'contract law', 'due diligence', 'regulatory compliance', 'intellectual property', 'litigation',
  // Software, Data & Cloud
  'python', 'sql', 'r', 'go', 'golang', 'rust', 'c++', 'java', 'typescript', 'javascript',
  'react', 'angular', 'vue.js', 'next.js', 'node.js', 'c#', '.net', 'asp.net', 'html', 'css', 'postgresql', 'mysql', 'mongodb', 'redis', 'kafka',
  'docker', 'kubernetes', 'aws', 'gcp', 'azure', 'ci/cd', 'terraform', 'microservices',
  'graphql', 'rest api', 'machine learning', 'deep learning', 'pytorch', 'spark', 'dbt',
  // Vietnamese trades. None that is also a benefit or a heading, such as "đào tạo" or "tuyển dụng"
  'kế toán', 'kiểm toán', 'kê khai thuế', 'quyết toán thuế', 'báo cáo thuế', 'báo cáo tài chính', 'công nợ', 'tính lương',
  'quản lý dự án', 'quản lý kho', 'xuất nhập khẩu', 'đấu thầu', 'thương mại điện tử', 'chăm sóc khách hàng', 'bán hàng',
  'thiết kế đồ họa', 'dựng phim', 'chụp ảnh', 'lập trình', 'kiểm thử', 'phân tích dữ liệu', 'học máy', 'thi công',
  'giám sát thi công', 'dự toán', 'an toàn lao động', 'điều dưỡng', 'giảng dạy', 'soạn thảo hợp đồng', 'tiếng anh',
  'tiếng nhật', 'tiếng trung', 'tiếng hàn',
  // East Asian Certifications & Domain Keywords
  'jlpt', 'n1', 'n2', 'topik', 'opic', 'hsk', 'toeic', 'ielts',
  'マイクロサービス', 'クラウド', 'アジャイル', 'データ分析',
  '마이크로서비스', '클라우드', '애자일', '데이터 분석',
  '微服务', '微服務', '云计算', '雲端運算', '数据分析', '數據分析', '供应链', '供應鏈',
];
