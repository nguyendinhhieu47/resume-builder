import type { SampleProfile } from './types.ts';

export const DESIGN_SAMPLE: SampleProfile = {
  title: 'CV Nhà thiết kế',
  personal: {
    fullName: 'Lang Liêu',
    title: 'Nhà thiết kế sản phẩm | Chỉ dùng hình vuông và hình tròn',
    email: 'langlieu@example.com',
    phone: 'Báo mộng',
    location: 'Đất Phong Châu',
    dateOfBirth: 'Đời Hùng Vương thứ 6',
    gender: 'male',
    objective:
      'Tạo ra sản phẩm giản dị mà dùng được mấy nghìn năm. Tin rằng hai hình cơ bản là đủ, hình thứ ba thường là do họp.',
  },
  experience: [
    {
      company: 'Triều đình Văn Lang',
      position: 'Người được chọn nối ngôi',
      location: 'Phong Châu',
      startDate: 'Sau cuộc thi',
      endDate: null,
      highlights: [
        'Thắng cuộc thi chọn người nối ngôi bằng hai chiếc bánh và một bài thuyết trình ngắn.',
        'Giữ nguyên thiết kế từ bản đầu tiên; đến nay chưa có yêu cầu chỉnh sửa.',
      ],
    },
    {
      company: 'Bếp nhà Lang Liêu',
      position: 'Nhà thiết kế sản phẩm',
      location: 'Phong Châu',
      startDate: 'Sau một giấc mộng',
      endDate: 'Ngày dâng lễ',
      highlights: [
        'Thiết kế bánh chưng vuông tượng trưng cho đất, bánh giầy tròn tượng trưng cho trời.',
        'Dùng lá dong làm bao bì: một màu, phân hủy được, không cần in.',
        'Thử nghiệm nhiều nồi; mỗi vòng phản hồi kéo dài một đêm canh lửa.',
      ],
    },
    {
      company: 'Ruộng nhà',
      position: 'Nông dân',
      location: 'Phong Châu',
      startDate: 'Thuở nhỏ',
      endDate: 'Khi có cuộc thi',
      highlights: [
        'Tự trồng nguyên liệu, nên luôn biết rõ chuỗi cung ứng.',
      ],
    },
  ],
  education: [
    {
      institution: 'Lớp học trong mơ',
      degree: 'Một đêm',
      field: 'Vật liệu: gạo nếp, đậu xanh, thịt lợn',
      startDate: 'Nửa đêm',
      endDate: 'Gà gáy',
      highlights: [
        'Giảng viên là một vị thần, không để lại tài liệu.',
      ],
    },
  ],
  volunteer: [
    {
      organization: 'Bếp chung ngày Tết',
      position: 'Người hướng dẫn gói bánh',
      startDate: 'Hai mươi bảy Tết',
      endDate: 'Giao thừa',
      highlights: [
        'Dạy cả làng gói bánh vuông mà không cần khuôn.',
        'Phân công ca trực nồi bánh; ca đêm luôn đông trẻ con nhất.',
      ],
    },
  ],
  skills: [
    { name: 'Hình vuông', level: 5 },
    { name: 'Hình tròn', level: 5 },
    { name: 'Gói lá, buộc lạt', level: 5 },
    { name: 'Canh lửa xuyên đêm', level: 4 },
    { name: 'Thuyết trình trước vua', level: 4 },
    { name: 'Sơn hào hải vị', level: 1 },
  ],
  languages: [
    { language: 'Tiếng Việt', fluency: 'native' },
  ],
  awards: [
    { title: 'Giải Nhất cuộc thi dâng lễ Tiên Vương', awarder: 'Vua Hùng', date: 'Tết năm ấy' },
  ],
  interests: ['Trồng lúa', 'Rửa lá dong', 'Ngủ sớm để nằm mơ'],
};
