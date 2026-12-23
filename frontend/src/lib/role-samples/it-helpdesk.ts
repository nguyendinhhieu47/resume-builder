import type { SampleProfile } from './types.ts';

export const IT_HELPDESK_SAMPLE: SampleProfile = {
  title: 'CV Nhân viên IT hỗ trợ',
  personal: {
    fullName: 'Đỗ Minh Khang',
    title: 'Nhân viên IT Helpdesk',
    email: 'minhkhang.do@example.com',
    phone: '0868 397 512',
    location: '72 Võ Văn Ngân, TP. Thủ Đức, TP. Hồ Chí Minh',
    dateOfBirth: '03/02/1997',
    gender: 'male',
    objective:
      'Phát triển lên vị trí quản trị hệ thống, bảo đảm hạ tầng CNTT của doanh nghiệp vận hành ổn định và an toàn.',
  },
  experience: [
    {
      company: 'Công ty TNHH Vận tải Kho vận Ngọc Hà Lâm',
      position: 'Nhân viên IT Helpdesk',
      location: 'TP. Hồ Chí Minh',
      startDate: '2021-09',
      endDate: null,
      highlights: [
        'Xử lý sự cố IT cho 250 người dùng tại văn phòng và 3 kho hàng, trung bình 40 yêu cầu mỗi tuần.',
        'Chuẩn hóa quy trình cấp phát máy tính, giảm thời gian bàn giao từ 2 ngày xuống 4 giờ.',
        'Quản trị tài khoản Microsoft 365 và phân quyền thư mục dùng chung.',
      ],
    },
    {
      company: 'Công ty Cổ phần Giải pháp Tin học Phương Nam',
      position: 'Kỹ thuật viên máy tính',
      location: 'TP. Hồ Chí Minh',
      startDate: '2019-06',
      endDate: '2021-08',
      highlights: [
        'Lắp đặt, bảo trì máy tính, máy in và mạng LAN cho 40+ khách hàng doanh nghiệp.',
        'Hướng dẫn người dùng sử dụng phần mềm văn phòng và bảo mật cơ bản.',
      ],
    },
  ],
  education: [
    {
      institution: 'Trường Đại học Sư phạm Kỹ thuật TP. Hồ Chí Minh',
      degree: 'Kỹ sư',
      field: 'Mạng máy tính và truyền thông dữ liệu',
      startDate: '2015-09',
      endDate: '2019-06',
      gpa: '3.0 / 4.0',
      highlights: [],
    },
  ],
  skills: [
    { name: 'Xử lý sự cố phần cứng, phần mềm', level: 5 },
    { name: 'Windows, Microsoft 365', level: 4 },
    { name: 'Mạng LAN, Wi-Fi', level: 4 },
    { name: 'Active Directory', level: 3 },
    { name: 'Sao lưu và phục hồi dữ liệu', level: 3 },
    { name: 'Hỗ trợ người dùng', level: 5 },
  ],
  languages: [{ language: 'Tiếng Anh', fluency: 'intermediate', certification: 'TOEIC 600' }],
  certifications: [{ title: 'CCNA', issuer: 'Cisco', date: '2022-05' }],
  interests: ['Lắp ráp máy tính', 'Cầu lông'],
};
