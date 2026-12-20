import type { SampleProfile } from './types.ts';

export const CUSTOMER_SERVICE_SAMPLE: SampleProfile = {
  title: 'CV Nhân viên chăm sóc khách hàng',
  personal: {
    fullName: 'Võ Hoàng Yến',
    title: 'Nhân viên chăm sóc khách hàng',
    email: 'hoangyen.vo@example.com',
    phone: '0945 160 783',
    location: '9 Mậu Thân, Quận Ninh Kiều, Cần Thơ',
    dateOfBirth: '27/09/1999',
    gender: 'female',
    objective:
      'Trở thành trưởng nhóm chăm sóc khách hàng, mang lại trải nghiệm tận tâm và nâng cao tỉ lệ khách hàng quay lại.',
  },
  experience: [
    {
      company: 'Công ty Cổ phần Điện máy Mekong',
      position: 'Nhân viên chăm sóc khách hàng',
      location: 'Cần Thơ',
      startDate: '2022-01',
      endDate: null,
      highlights: [
        'Tiếp nhận 80+ cuộc gọi và tin nhắn mỗi ngày qua tổng đài, Zalo và fanpage.',
        'Duy trì điểm hài lòng khách hàng 4,8/5 trong 8 quý liên tiếp.',
        'Đề xuất mẫu câu trả lời chuẩn giúp giảm 20% thời gian xử lý khiếu nại.',
      ],
    },
    {
      company: 'Chuỗi cửa hàng Thời trang Mây',
      position: 'Nhân viên bán hàng',
      location: 'Cần Thơ',
      startDate: '2020-06',
      endDate: '2021-12',
      highlights: [
        'Tư vấn sản phẩm và chăm sóc khách hàng thân thiết tại cửa hàng.',
        'Đạt doanh số cao nhất cửa hàng trong 5 tháng.',
      ],
    },
  ],
  education: [
    {
      institution: 'Trường Đại học Cần Thơ',
      degree: 'Cử nhân',
      field: 'Quản trị dịch vụ du lịch và lữ hành',
      startDate: '2017-09',
      endDate: '2021-06',
      gpa: '3.1 / 4.0',
      highlights: [],
    },
  ],
  skills: [
    { name: 'Giao tiếp qua điện thoại', level: 5 },
    { name: 'Xử lý khiếu nại', level: 4 },
    { name: 'Kiên nhẫn, thấu hiểu', level: 5 },
    { name: 'Phần mềm tổng đài, CRM', level: 3 },
    { name: 'Tin học văn phòng', level: 4 },
  ],
  languages: [{ language: 'Tiếng Anh', fluency: 'intermediate' }],
  awards: [
    { title: 'Nhân viên được khách hàng khen ngợi nhiều nhất 2023', awarder: 'Điện máy Mekong', date: '2024-01' },
  ],
  interests: ['Nghe nhạc', 'Cắm hoa'],
};
