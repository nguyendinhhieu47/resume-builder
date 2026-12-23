import type { SampleProfile } from './types.ts';

export const FRESH_GRADUATE_SAMPLE: SampleProfile = {
  title: 'CV Sinh viên mới tốt nghiệp',
  personal: {
    fullName: 'Bùi Đức Anh',
    title: 'Sinh viên mới tốt nghiệp ngành Tài chính – Ngân hàng',
    email: 'ducanh.bui@example.com',
    phone: '0389 641 027',
    location: '35 Lý Thường Kiệt, TP. Huế, Thừa Thiên Huế',
    dateOfBirth: '08/07/2002',
    gender: 'male',
    objective:
      'Mong muốn bắt đầu sự nghiệp ở vị trí giao dịch viên hoặc chuyên viên quan hệ khách hàng tại ngân hàng, học hỏi nhanh và đóng góp vào kết quả của chi nhánh.',
  },
  experience: [
    {
      company: 'Ngân hàng TMCP Phú Xuân – Chi nhánh Huế',
      position: 'Thực tập sinh quan hệ khách hàng',
      location: 'Huế',
      startDate: '2024-01',
      endDate: '2024-04',
      highlights: [
        'Soạn hồ sơ vay tiêu dùng và mở tài khoản cho khách hàng cá nhân dưới sự hướng dẫn của chuyên viên.',
        'Giới thiệu thành công 40+ khách hàng cài đặt ngân hàng số.',
      ],
    },
    {
      company: 'Câu lạc bộ Tài chính sinh viên',
      position: 'Trưởng ban truyền thông',
      location: 'Huế',
      startDate: '2022-09',
      endDate: '2023-12',
      highlights: [
        'Tổ chức 6 buổi chia sẻ về đầu tư cá nhân với 500+ sinh viên tham dự.',
        'Quản lý fanpage câu lạc bộ, tăng 3.000 người theo dõi.',
      ],
    },
  ],
  education: [
    {
      institution: 'Trường Đại học Kinh tế – Đại học Huế',
      degree: 'Cử nhân',
      field: 'Tài chính – Ngân hàng',
      startDate: '2020-09',
      endDate: '2024-06',
      gpa: '3.45 / 4.0',
      highlights: ['Học bổng khuyến khích học tập 4 học kỳ.'],
    },
  ],
  volunteer: [
    {
      organization: 'Chiến dịch Mùa hè xanh',
      position: 'Tình nguyện viên',
      startDate: '2022-07',
      endDate: '2022-08',
      highlights: ['Dạy học và hỗ trợ xây sân chơi cho trẻ em tại huyện A Lưới.'],
    },
  ],
  skills: [
    { name: 'Tin học văn phòng', level: 4 },
    { name: 'Phân tích báo cáo tài chính', level: 3 },
    { name: 'Giao tiếp, thuyết trình', level: 4 },
    { name: 'Làm việc nhóm', level: 5 },
    { name: 'Học hỏi nhanh', level: 5 },
  ],
  languages: [{ language: 'Tiếng Anh', fluency: 'professional', certification: 'IELTS 6.0' }],
  certifications: [{ title: 'Chứng chỉ MOS Excel', issuer: 'Microsoft', date: '2023-06' }],
  awards: [
    { title: 'Giải Nhì cuộc thi Nhà đầu tư trẻ cấp trường', awarder: 'Trường Đại học Kinh tế Huế', date: '2023-04' },
  ],
  interests: ['Đọc sách', 'Bóng chuyền'],
};
