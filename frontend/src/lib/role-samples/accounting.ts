import type { SampleProfile } from './types.ts';

export const ACCOUNTING_SAMPLE: SampleProfile = {
  title: 'CV Nhân viên kế toán',
  personal: {
    fullName: 'Tấm',
    title: 'Chuyên viên phân loại thóc gạo | Không lệch một hạt',
    email: 'tam@example.com',
    phone: 'Nhắn qua chim sẻ',
    location: 'Ngôi nhà cạnh giếng, cuối làng',
    dateOfBirth: 'Ngày xửa ngày xưa',
    gender: 'female',
    objective:
      'Tìm nơi làm việc có số liệu rõ ràng, thóc ra thóc, gạo ra gạo. Đi làm đúng giờ, riêng ngày hội xin về sớm.',
  },
  experience: [
    {
      company: 'Hoàng cung',
      position: 'Quản lý kho kiêm hoàng hậu',
      location: 'Kinh thành',
      startDate: 'Sau ngày hội làng',
      endDate: null,
      highlights: [
        'Được tuyển qua một vòng thử giày duy nhất, vừa khít.',
        'Đối chiếu thóc nhập kho với gạo xuất kho, không lệch một hạt.',
      ],
    },
    {
      company: 'Nhà dì ghẻ',
      position: 'Chuyên viên phân loại thóc gạo',
      location: 'Sân trước',
      startDate: 'Sáng ngày hội',
      endDate: 'Chiều ngày hội',
      highlights: [
        'Tách một thúng thóc trộn gạo thành hai sổ riêng trong một buổi.',
        'Quản lý đội chim sẻ: làm nhanh, đúng hạn, không ăn mất hạt nào.',
        'Hoàn tất khóa sổ kịp giờ trẩy hội.',
      ],
    },
    {
      company: 'Giếng nhà',
      position: 'Nhân viên theo dõi tài sản sinh học',
      location: 'Bờ giếng',
      startDate: 'Một buổi bắt tép',
      endDate: 'Vài tháng sau',
      highlights: [
        'Chăm sóc một cá bống, định mức mỗi bữa một bát cơm.',
        'Ghi nhận thất thoát một giỏ tép; đã xác định nguyên nhân.',
      ],
    },
  ],
  education: [
    {
      institution: 'Lớp học của Ông Bụt',
      degree: 'Học theo tình huống',
      field: 'Kiểm kê và giữ bình tĩnh',
      startDate: 'Lần khóc đầu tiên',
      endDate: 'Lần khóc thứ ba',
      highlights: [
        'Mỗi buổi học mở đầu bằng cùng một câu hỏi.',
      ],
    },
  ],
  skills: [
    { name: 'Phân loại thóc gạo', level: 5 },
    { name: 'Quản lý đội chim sẻ', level: 5 },
    { name: 'Têm trầu cánh phượng', level: 5 },
    { name: 'Nuôi cá bống', level: 4 },
    { name: 'Giữ giày', level: 2 },
  ],
  languages: [
    { language: 'Tiếng Việt', fluency: 'native' },
    { language: 'Tiếng chim sẻ', fluency: 'professional' },
  ],
  certifications: [
    { title: 'Chứng nhận vừa giày', issuer: 'Hoàng cung', date: 'Ngày hội làng' },
  ],
  interests: ['Trẩy hội', 'Cho cá ăn'],
};
