import type { SampleProfile } from './types.ts';

export const IT_HELPDESK_SAMPLE: SampleProfile = {
  title: 'CV Nhân viên IT hỗ trợ',
  personal: {
    fullName: 'Thạch Sanh',
    title: 'Nhân viên xử lý sự cố chằn tinh | Trực cả ban đêm',
    email: 'thachsanh@example.com',
    phone: 'Gảy đàn ba tiếng',
    location: 'Gốc đa đầu làng',
    dateOfBirth: 'Ngày xửa ngày xưa',
    gender: 'male',
    objective:
      'Giữ cho hệ thống không có chằn tinh. Mong được ghi đúng tên người xử lý trong biên bản sự cố.',
  },
  experience: [
    {
      company: 'Hoàng cung',
      position: 'Trưởng nhóm hạ tầng kiêm phò mã',
      location: 'Kinh thành',
      startDate: 'Sau vụ hang đại bàng',
      endDate: null,
      highlights: [
        'Vận hành niêu cơm tự mở rộng theo số người dùng, chưa từng báo hết dung lượng.',
        'Phục vụ quân của mười tám nước chư hầu bằng một niêu duy nhất.',
        'Dùng tiếng đàn để hạ nhiệt xung đột; các bên đồng ý rút quân.',
      ],
    },
    {
      company: 'Miếu làng',
      position: 'Nhân viên trực ca đêm',
      location: 'Cạnh rừng',
      startDate: 'Một đêm trực thay',
      endDate: 'Sáng hôm sau',
      highlights: [
        'Tiếp nhận ca trực vào phút chót, không có tài liệu bàn giao.',
        'Xử lý dứt điểm sự cố chằn tinh, thu hồi một bộ cung tên vàng.',
        'Biên bản sự cố ghi tên đồng nghiệp Lý Thông. Đã khiếu nại thành công.',
      ],
    },
    {
      company: 'Gốc đa',
      position: 'Tiều phu, làm việc tự do',
      location: 'Bìa rừng',
      startDate: 'Thuở nhỏ',
      endDate: 'Ngày gặp Lý Thông',
      highlights: [
        'Vận hành một chiếc rìu nhiều năm, không cần nâng cấp.',
      ],
    },
  ],
  education: [
    {
      institution: 'Lớp võ dưới gốc đa',
      degree: 'Tốt nghiệp',
      field: 'Võ nghệ và phép thần thông',
      startDate: 'Thuở nhỏ',
      endDate: 'Khi thành thạo',
      highlights: [
        'Học một thầy một trò, thầy từ trên trời xuống.',
      ],
    },
  ],
  volunteer: [
    {
      organization: 'Đội cứu hộ hang sâu',
      position: 'Tình nguyện viên',
      startDate: 'Một chiều đốn củi',
      endDate: 'Khi có người thả dây',
      highlights: [
        'Đưa công chúa ra khỏi hang đại bàng, xong việc mới xin dây kéo lên sau cùng.',
        'Tiện đường giải cứu thái tử con vua Thủy Tề.',
      ],
    },
  ],
  skills: [
    { name: 'Xử lý sự cố chằn tinh', level: 5 },
    { name: 'Mở rộng niêu cơm', level: 5 },
    { name: 'Cứu hộ trong hang sâu', level: 5 },
    { name: 'Gảy đàn', level: 4 },
    { name: 'Dùng rìu', level: 5 },
    { name: 'Đọc kỹ lời nhờ vả', level: 1 },
  ],
  languages: [
    { language: 'Tiếng Việt', fluency: 'native' },
    { language: 'Tiếng đàn', fluency: 'fluent' },
  ],
  awards: [
    { title: 'Cây đàn thần', awarder: 'Vua Thủy Tề', date: 'Sau chuyến cứu hộ' },
  ],
  interests: ['Đốn củi', 'Nấu cơm', 'Âm nhạc'],
};
