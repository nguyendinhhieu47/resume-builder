import type { SampleProfile } from './types.ts';

export const CUSTOMER_SERVICE_SAMPLE: SampleProfile = {
  title: 'CV Nhân viên chăm sóc khách hàng',
  personal: {
    fullName: 'Ông Bụt',
    title: 'Chuyên viên hỗ trợ | Vì sao con khóc?',
    email: 'but@example.com',
    phone: 'Khóc là gặp',
    location: 'Có mặt tại nơi cần',
    dateOfBirth: 'Trước cả ngày xửa ngày xưa',
    gender: 'male',
    objective:
      'Có mặt trước khi khách kịp gọi. Lắng nghe trước, giải pháp sau, và luôn mở đầu bằng cùng một câu hỏi.',
  },
  experience: [
    {
      company: 'Truyện cổ tích',
      position: 'Chuyên viên hỗ trợ tuyến đầu',
      location: 'Bờ giếng, bìa rừng, sân nhà',
      startDate: 'Ngày xửa ngày xưa',
      endDate: null,
      highlights: [
        'Mở đầu mọi cuộc hỗ trợ bằng “Vì sao con khóc?”, chưa từng đổi kịch bản.',
        'Thời gian phản hồi trung bình: một tiếng nấc.',
        'Điều phối đội chim sẻ nhặt xong một thúng thóc trộn gạo trong buổi sáng.',
        'Hướng dẫn khách nuôi cá bống và theo dõi đến khi có kết quả.',
      ],
    },
    {
      company: 'Tổ xử lý ca khó',
      position: 'Cố vấn giải pháp',
      location: 'Rừng tre',
      startDate: 'Một mùa cưới',
      endDate: 'Khi đủ trăm đốt',
      highlights: [
        'Hướng dẫn khách ghép cây tre trăm đốt bằng hai câu lệnh: “Khắc nhập” và “Khắc xuất”.',
        'Tài liệu hướng dẫn dài bốn chữ, khách dùng được ngay.',
      ],
    },
    {
      company: 'Văn phòng trên mây',
      position: 'Nhân viên trực tổng đài',
      location: 'Trên cao',
      startDate: 'Thuở râu còn đen',
      endDate: 'Ngày xửa ngày xưa',
      highlights: [
        'Phân biệt được khóc vì buồn, khóc vì đói và khóc để xin quà.',
        'Chuyển đúng ca cần giúp cho tuyến đầu, tức là cùng một người.',
      ],
    },
  ],
  education: [
    {
      institution: 'Trường Lắng nghe',
      degree: 'Nhiều đời',
      field: 'Đặt đúng một câu hỏi',
      startDate: 'Thuở râu còn đen',
      endDate: 'Khi râu bạc',
      highlights: [
        'Tốt nghiệp khi thôi ngắt lời người khác.',
      ],
    },
  ],
  volunteer: [
    {
      organization: 'Hội những người hiền',
      position: 'Hội viên lâu năm',
      startDate: 'Từ ngày lập hội',
      endDate: 'Nay vẫn sinh hoạt',
      highlights: [
        'Góp mặt trong hầu hết truyện, thường chỉ xuất hiện một trang.',
      ],
    },
  ],
  skills: [
    { name: 'Lắng nghe', level: 5 },
    { name: 'Xuất hiện đúng lúc', level: 5 },
    { name: 'Hướng dẫn ngắn gọn', level: 5 },
    { name: 'Điều phối chim sẻ', level: 4 },
    { name: 'Biến mất sau khi xong việc', level: 5 },
  ],
  languages: [
    { language: 'Tiếng Việt', fluency: 'native' },
    { language: 'Tiếng khóc', fluency: 'fluent' },
  ],
  awards: [
    { title: 'Nhân viên được gọi nhiều nhất', awarder: 'Trẻ em cả nước', date: 'Hằng năm' },
  ],
  interests: ['Chải râu', 'Đi bộ trên mây', 'Trồng tre'],
};
