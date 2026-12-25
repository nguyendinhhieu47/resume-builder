import type { SampleProfile } from './types.ts';

export const FRESH_GRADUATE_SAMPLE: SampleProfile = {
  title: 'CV Người mới ra trường',
  personal: {
    fullName: 'Thánh Gióng',
    title: 'Ứng viên mới ra trường | Tăng trưởng vượt bậc',
    email: 'giong@example.com',
    phone: 'Nhờ sứ giả chuyển lời',
    location: 'Làng Phù Đổng',
    dateOfBirth: 'Đời Hùng Vương thứ 6',
    gender: 'male',
    objective:
      'Ba năm đầu không phát biểu, sau đó tăng trưởng vượt bậc. Tìm vị trí có mục tiêu rõ ràng, có cấp ngựa sắt và bao cơm.',
  },
  experience: [
    {
      company: 'Triều đình Hùng Vương',
      position: 'Dũng sĩ, hợp đồng một chiến dịch',
      location: 'Từ Phù Đổng đến Trâu Sơn',
      startDate: 'Khi sứ giả tới',
      endDate: 'Khi hết giặc',
      highlights: [
        'Hoàn thành toàn bộ mục tiêu ngay trong lần đi làm đầu tiên.',
        'Khi roi sắt gãy, chuyển sang dùng tre bên đường mà không xin thêm ngân sách.',
        'Bàn giao áo giáp tại núi Sóc rồi rời đi, không chờ xét thưởng.',
        'Để lại nhiều ao hồ hình vết chân ngựa làm tài liệu bàn giao.',
      ],
    },
    {
      company: 'Nhà mẹ',
      position: 'Thực tập sinh quan sát',
      location: 'Làng Phù Đổng',
      startDate: 'Ngày chào đời',
      endDate: 'Ba tuổi',
      highlights: [
        'Ba năm không nói, không cười, không đặt câu hỏi trong cuộc họp nào.',
        'Câu nói đầu tiên là nhận việc.',
        'Gửi yêu cầu thiết bị trong câu thứ hai: ngựa sắt, roi sắt, áo giáp sắt.',
      ],
    },
  ],
  education: [
    {
      institution: 'Làng Phù Đổng',
      degree: 'Tốt nghiệp sớm',
      field: 'Lớn nhanh',
      startDate: 'Ba tuổi',
      endDate: 'Vài bữa cơm sau',
      highlights: [
        'Từ một cậu bé thành tráng sĩ; áo vừa mặc xong đã chật.',
        'Học bổng toàn phần: cả làng góp gạo.',
      ],
    },
  ],
  volunteer: [
    {
      organization: 'Bà con làng Phù Đổng',
      position: 'Người được góp gạo',
      startDate: 'Khi sứ giả về kinh',
      endDate: 'Khi áo giáp rèn xong',
      highlights: [
        'Nhận bảy nong cơm, ba nong cà; cam kết trả ơn bằng kết quả.',
      ],
    },
  ],
  skills: [
    { name: 'Tăng trưởng', level: 5 },
    { name: 'Cưỡi ngựa sắt', level: 5 },
    { name: 'Tận dụng vật liệu tại chỗ', level: 5 },
    { name: 'Ăn cơm', level: 5 },
    { name: 'Nói chuyện phiếm', level: 1 },
  ],
  languages: [
    { language: 'Tiếng Việt', fluency: 'native' },
  ],
  certifications: [
    { title: 'Giấy chứng nhận sức khỏe loại tốt', issuer: 'Bà con trong làng', date: 'Sau bữa cơm' },
  ],
  awards: [
    { title: 'Phù Đổng Thiên Vương', awarder: 'Vua Hùng', date: 'Sau chiến thắng' },
  ],
  interests: ['Tre đằng ngà', 'Ngựa', 'Cơm với cà'],
};
