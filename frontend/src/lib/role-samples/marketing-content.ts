import type { SampleProfile } from './types.ts';

export const MARKETING_CONTENT_SAMPLE: SampleProfile = {
  title: 'CV Chuyên viên nội dung marketing',
  personal: {
    fullName: 'Nguyễn Thảo Vy',
    title: 'Chuyên viên Content Marketing',
    email: 'thaovy.nguyen@example.com',
    phone: '0938 562 104',
    location: '128 Nguyễn Trãi, Quận Thanh Xuân, Hà Nội',
    dateOfBirth: '22/03/1998',
    gender: 'female',
    objective:
      'Phát triển thành người phụ trách nội dung cho thương hiệu tiêu dùng, kết hợp viết sáng tạo với số liệu để tăng tương tác và doanh thu.',
  },
  experience: [
    {
      company: 'Công ty Cổ phần Mỹ phẩm Lá Xanh',
      position: 'Chuyên viên Content Marketing',
      location: 'Hà Nội',
      startDate: '2022-05',
      endDate: null,
      highlights: [
        'Lên kế hoạch và viết nội dung cho fanpage 250.000 người theo dõi và website.',
        'Tăng 45% lượt tương tác trung bình mỗi bài sau 6 tháng nhờ lịch nội dung theo chủ đề.',
        'Phối hợp với KOC triển khai 12 chiến dịch ra mắt sản phẩm.',
      ],
    },
    {
      company: 'Agency Truyền thông Gió Mới',
      position: 'Nhân viên viết nội dung',
      location: 'Hà Nội',
      startDate: '2020-07',
      endDate: '2022-04',
      highlights: [
        'Viết bài SEO, kịch bản video ngắn cho 8 khách hàng ngành F&B và giáo dục.',
        'Đưa 30 bài viết lên trang 1 Google với từ khóa mục tiêu.',
      ],
    },
  ],
  education: [
    {
      institution: 'Học viện Báo chí và Tuyên truyền',
      degree: 'Cử nhân',
      field: 'Quan hệ công chúng',
      startDate: '2016-09',
      endDate: '2020-06',
      gpa: '3.4 / 4.0',
      highlights: [],
    },
  ],
  skills: [
    { name: 'Viết nội dung mạng xã hội', level: 5 },
    { name: 'Viết bài chuẩn SEO', level: 4 },
    { name: 'Kịch bản video ngắn', level: 4 },
    { name: 'Lập lịch nội dung', level: 4 },
    { name: 'Canva, CapCut', level: 4 },
    { name: 'Google Analytics', level: 3 },
  ],
  languages: [{ language: 'Tiếng Anh', fluency: 'professional', certification: 'IELTS 6.5' }],
  certifications: [
    { title: 'Chứng chỉ Digital Marketing căn bản', issuer: 'Trung tâm Đào tạo Sao Mai', date: '2021-08' },
  ],
  interests: ['Chụp ảnh', 'Du lịch', 'Viết blog'],
};
