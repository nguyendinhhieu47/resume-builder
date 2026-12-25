import type { SampleProfile } from './types.ts';

export const HR_SAMPLE: SampleProfile = {
  title: 'CV Chuyên viên nhân sự',
  personal: {
    fullName: 'Bà Nguyệt',
    title: 'Chuyên gia ghép đôi | Hợp đồng trọn đời',
    email: 'banguyet@example.com',
    phone: 'Giật nhẹ sợi chỉ đỏ',
    location: 'Cung trăng, có mặt tại các sân đình',
    dateOfBirth: 'Một đêm trăng tròn',
    gender: 'female',
    objective:
      'Đưa đúng người đến đúng người. Chỉ nhận hợp đồng dài hạn, không làm thời vụ, không bảo hành khi khách tự tháo chỉ.',
  },
  experience: [
    {
      company: 'Văn phòng Ông Tơ Bà Nguyệt',
      position: 'Đồng sáng lập, phụ trách ghép đôi',
      location: 'Khắp nơi',
      startDate: 'Từ khi có trăng',
      endDate: null,
      highlights: [
        'Ghép đôi bằng chỉ đỏ, không cần phỏng vấn vòng hai.',
        'Kết nối ứng viên cách nhau nghìn dặm, kể cả khi hai bên chưa có nhu cầu.',
        'Thời hạn hợp đồng tiêu chuẩn: trăm năm.',
        'Xử lý phản hồi “sao mãi chưa đến lượt” với số lượng lớn mỗi dịp Tết.',
      ],
    },
    {
      company: 'Kho chỉ đỏ',
      position: 'Quản lý vật tư',
      location: 'Cung trăng',
      startDate: 'Trăng non',
      endDate: 'Trăng tròn',
      highlights: [
        'Bảo đảm nguồn chỉ bền, mảnh và khó thấy bằng mắt thường.',
        'Gỡ rối các trường hợp một người bị buộc hai đầu chỉ.',
        'Kiểm kê hằng tháng, đúng vào đêm rằm.',
      ],
    },
  ],
  education: [
    {
      institution: 'Lớp xe chỉ luồn kim',
      degree: 'Nghệ nhân',
      field: 'Se duyên ứng dụng',
      startDate: 'Trăng khuyết',
      endDate: 'Trăng rằm',
      highlights: [
        'Thực hành trên bản đồ, vì hai đầu chỉ thường ở hai làng.',
      ],
    },
  ],
  skills: [
    { name: 'Ghép đôi', level: 5 },
    { name: 'Xe chỉ, thắt nút', level: 5 },
    { name: 'Nhìn người', level: 5 },
    { name: 'Lắng nghe phụ huynh hai bên', level: 4 },
    { name: 'Quản lý kỳ vọng', level: 3 },
    { name: 'Giải thích sự chậm trễ', level: 4 },
  ],
  languages: [
    { language: 'Tiếng Việt', fluency: 'native' },
    { language: 'Ngôn ngữ ánh mắt', fluency: 'fluent' },
  ],
  awards: [
    { title: 'Được nhắc tên trong nhiều thiệp cưới', awarder: 'Các cặp đôi', date: 'Mùa cưới' },
  ],
  interests: ['Ngắm trăng', 'Dự đám cưới', 'Đan lát'],
};
