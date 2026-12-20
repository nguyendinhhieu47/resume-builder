import type { SampleProfile } from './types.ts';

export const ACCOUNTING_SAMPLE: SampleProfile = {
  title: 'CV Kế toán tổng hợp',
  personal: {
    fullName: 'Lê Thị Thu Hà',
    title: 'Kế toán tổng hợp',
    email: 'thuha.le@example.com',
    phone: '0912 734 590',
    location: '27 Trần Phú, Quận Hải Châu, Đà Nẵng',
    dateOfBirth: '05/11/1994',
    gender: 'female',
    objective:
      'Đảm nhận vị trí kế toán trưởng tại doanh nghiệp sản xuất, bảo đảm số liệu chính xác, đúng hạn và hỗ trợ ban giám đốc ra quyết định.',
  },
  experience: [
    {
      company: 'Công ty TNHH Thực phẩm Biển Đông',
      position: 'Kế toán tổng hợp',
      location: 'Đà Nẵng',
      startDate: '2020-04',
      endDate: null,
      highlights: [
        'Lập báo cáo tài chính, báo cáo thuế tháng, quý, năm cho doanh nghiệp doanh thu 120 tỷ đồng.',
        'Rút ngắn thời gian khóa sổ cuối tháng từ 7 xuống 4 ngày làm việc.',
        'Làm việc trực tiếp với kiểm toán độc lập và cơ quan thuế khi quyết toán.',
      ],
    },
    {
      company: 'Công ty Cổ phần Xây dựng Sông Hàn',
      position: 'Kế toán công nợ',
      location: 'Đà Nẵng',
      startDate: '2017-08',
      endDate: '2020-03',
      highlights: [
        'Theo dõi công nợ 150+ nhà cung cấp và khách hàng, đối chiếu hằng tháng.',
        'Giảm 30% công nợ quá hạn nhờ quy trình nhắc nợ định kỳ.',
      ],
    },
  ],
  education: [
    {
      institution: 'Trường Đại học Kinh tế – Đại học Đà Nẵng',
      degree: 'Cử nhân',
      field: 'Kế toán',
      startDate: '2013-09',
      endDate: '2017-06',
      gpa: '3.3 / 4.0',
      highlights: [],
    },
  ],
  skills: [
    { name: 'Lập báo cáo tài chính', level: 5 },
    { name: 'Kê khai và quyết toán thuế', level: 5 },
    { name: 'Phần mềm MISA, FAST', level: 4 },
    { name: 'Excel nâng cao', level: 4 },
    { name: 'Chuẩn mực kế toán Việt Nam', level: 4 },
    { name: 'Phân tích chi phí', level: 3 },
  ],
  languages: [{ language: 'Tiếng Anh', fluency: 'intermediate' }],
  certifications: [
    { title: 'Chứng chỉ Kế toán trưởng', issuer: 'Bộ Tài chính', date: '2022-10' },
  ],
  interests: ['Yoga', 'Nấu ăn'],
};
