import type { SampleProfile } from './types.ts';

export const SALES_SAMPLE: SampleProfile = {
  title: 'CV Nhân viên kinh doanh',
  personal: {
    fullName: 'Thằng Bờm',
    title: 'Chuyên viên đàm phán | Đã từ chối ba bò chín trâu',
    email: 'bom@example.com',
    phone: 'Hỏi Phú ông',
    location: 'Đầu làng, dưới gốc cau',
    dateOfBirth: 'Mùa cau năm ấy',
    gender: 'male',
    objective:
      'Tìm một thương vụ mà cả hai bên cùng cười. Không nhận hàng cồng kềnh, không nhận thứ phải chăn, ưu tiên thanh toán ngay bằng xôi.',
  },
  experience: [
    {
      company: 'Tự doanh, ngành quạt mo',
      position: 'Trưởng nhóm đàm phán',
      location: 'Sân đình',
      startDate: 'Từ khi có quạt mo',
      endDate: null,
      highlights: [
        'Phụ trách trọn vẹn một khách hàng lớn: Phú ông.',
        'Từ chối ba bò chín trâu, ao sâu cá mè, bè gỗ lim và chim đồi mồi.',
        'Chốt đơn bằng nắm xôi: giao tại chỗ, không công nợ, không bảo hành.',
        'Giữ nụ cười đến phút cuối, thời điểm khách biết là đã đúng giá.',
      ],
    },
    {
      company: 'Hàng cau nhà Bờm',
      position: 'Nhân viên phát triển sản phẩm',
      location: 'Vườn sau',
      startDate: 'Mùa mo rụng',
      endDate: 'Khi có quạt mo',
      highlights: [
        'Biến mo cau rụng thành quạt mát, chi phí nguyên liệu bằng không.',
        'Thử nghiệm sản phẩm mỗi trưa hè, thường ngủ quên khi đang thử.',
      ],
    },
  ],
  education: [
    {
      institution: 'Trường làng',
      degree: 'Học qua ca dao',
      field: 'Kinh tế học về nhu cầu thật',
      startDate: 'Thuở nhỏ',
      endDate: 'Lúc đói bụng',
      highlights: [
        'Luận văn mười câu lục bát, đến nay cả nước còn thuộc.',
      ],
    },
  ],
  volunteer: [
    {
      organization: 'Hội trẻ chăn trâu',
      position: 'Người quạt',
      startDate: 'Mùa hè',
      endDate: 'Mùa hè năm sau',
      highlights: [
        'Quạt mát miễn phí cho cả nhóm vào giờ nghỉ trưa.',
        'Không cho mượn quạt, kể cả khi có người trả giá.',
      ],
    },
  ],
  skills: [
    { name: 'Nói không', level: 5 },
    { name: 'Kiên nhẫn chờ đúng giá', level: 5 },
    { name: 'Định giá quạt mo', level: 5 },
    { name: 'Đọc vị Phú ông', level: 4 },
    { name: 'Chăn trâu', level: 1 },
    { name: 'Ăn xôi', level: 5 },
  ],
  languages: [
    { language: 'Tiếng Việt, thể lục bát', fluency: 'native' },
  ],
  certifications: [
    { title: 'Chứng nhận chủ sở hữu quạt mo', issuer: 'Bà con trong làng', date: 'Mùa hè' },
  ],
  awards: [
    { title: 'Thương vụ được nhắc lại nhiều nhất', awarder: 'Ca dao', date: 'Nhiều đời nay' },
  ],
  interests: ['Quạt mát', 'Xôi nóng', 'Ngủ trưa'],
};
