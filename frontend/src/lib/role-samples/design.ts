import type { SampleProfile } from './types.ts';

export const DESIGN_SAMPLE: SampleProfile = {
  title: 'CV Nhà thiết kế đồ họa',
  personal: {
    fullName: 'Huỳnh Gia Hân',
    title: 'Nhà thiết kế đồ họa',
    email: 'giahan.huynh@example.com',
    phone: '0907 925 438',
    location: '210 Điện Biên Phủ, Quận Bình Thạnh, TP. Hồ Chí Minh',
    dateOfBirth: '11/12/1998',
    gender: 'female',
    objective:
      'Phát triển theo hướng thiết kế nhận diện thương hiệu và giao diện, tạo ra sản phẩm đẹp, dễ dùng và đúng mục tiêu kinh doanh.',
  },
  experience: [
    {
      company: 'Studio Sáng tạo Mặt Trời Nhỏ',
      position: 'Graphic Designer',
      location: 'TP. Hồ Chí Minh',
      startDate: '2021-10',
      endDate: null,
      highlights: [
        'Thiết kế bộ nhận diện thương hiệu cho 15 khách hàng F&B và bán lẻ.',
        'Thiết kế ấn phẩm, banner quảng cáo và bao bì cho 40+ chiến dịch.',
        'Xây dựng thư viện mẫu thiết kế giúp đội rút ngắn 30% thời gian sản xuất.',
      ],
    },
    {
      company: 'Công ty TNHH In ấn Kim Phát',
      position: 'Nhân viên thiết kế',
      location: 'TP. Hồ Chí Minh',
      startDate: '2020-03',
      endDate: '2021-09',
      highlights: [
        'Dàn trang catalogue, tờ rơi và chuẩn bị file in đúng kỹ thuật.',
        'Làm việc trực tiếp với khách hàng để chỉnh sửa theo yêu cầu.',
      ],
    },
  ],
  education: [
    {
      institution: 'Trường Đại học Kiến trúc TP. Hồ Chí Minh',
      degree: 'Cử nhân',
      field: 'Thiết kế đồ họa',
      startDate: '2016-09',
      endDate: '2020-06',
      highlights: [],
    },
  ],
  skills: [
    { name: 'Adobe Illustrator', level: 5 },
    { name: 'Adobe Photoshop', level: 5 },
    { name: 'Figma', level: 4 },
    { name: 'Nhận diện thương hiệu', level: 4 },
    { name: 'Typography, bố cục', level: 4 },
    { name: 'After Effects', level: 3 },
  ],
  languages: [{ language: 'Tiếng Anh', fluency: 'professional' }],
  awards: [
    { title: 'Giải Ba cuộc thi thiết kế bao bì sinh viên', awarder: 'Hội Thiết kế trẻ TP. HCM', date: '2019-11' },
  ],
  interests: ['Vẽ minh họa', 'Triển lãm nghệ thuật'],
};
