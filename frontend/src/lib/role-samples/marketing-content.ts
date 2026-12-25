import type { SampleProfile } from './types.ts';

export const MARKETING_CONTENT_SAMPLE: SampleProfile = {
  title: 'CV Chuyên viên marketing',
  personal: {
    fullName: 'Mai An Tiêm',
    title: 'Trưởng nhóm marketing dưa hấu | Chi phí quảng cáo 0 đồng',
    email: 'antiem@example.com',
    phone: 'Thả dưa ra biển',
    location: 'Đảo hoang, biển Nga Sơn',
    dateOfBirth: 'Đời Hùng Vương thứ 17',
    gender: 'male',
    objective:
      'Xây dựng thương hiệu từ hai bàn tay trắng, theo nghĩa đen. Tìm môi trường có đất cát, có thủy triều và ít họp.',
  },
  experience: [
    {
      company: 'Dưa hấu An Tiêm',
      position: 'Nhà sáng lập kiêm trưởng nhóm marketing',
      location: 'Đảo hoang',
      startDate: 'Vụ dưa đầu tiên',
      endDate: null,
      highlights: [
        'Khắc tên lên vỏ dưa rồi thả ra biển; thủy triều lo phần phân phối.',
        'Thu hút thuyền buôn tự tìm đến đảo đổi gạo, vải và gia vị.',
        'Tiếp cận được cả nhà vua, dù nhà vua không nằm trong nhóm mục tiêu.',
        'Chi phí quảng cáo: 0 đồng. Chi phí dao khắc: một con dao.',
      ],
    },
    {
      company: 'Đảo hoang',
      position: 'Chuyên viên nghiên cứu sản phẩm',
      location: 'Bãi cát',
      startDate: 'Ngày đặt chân lên đảo',
      endDate: 'Vụ dưa đầu tiên',
      highlights: [
        'Phát hiện hạt giống do chim mang tới, đối tác không cần hợp đồng.',
        'Thử vị trên nhóm khảo sát gồm vợ và các con; tỉ lệ hài lòng 100%.',
      ],
    },
    {
      company: 'Triều đình Hùng Vương',
      position: 'Quan trong triều',
      location: 'Phong Châu',
      startDate: 'Thuở trẻ',
      endDate: 'Một câu nói thẳng',
      highlights: [
        'Nói thật về quà biếu trước mặt người tặng; được chuyển ra đảo.',
      ],
    },
  ],
  education: [
    {
      institution: 'Trường đời, cơ sở ngoài đảo',
      degree: 'Tự học',
      field: 'Nông nghiệp trên cát',
      startDate: 'Năm thứ nhất',
      endDate: 'Mùa dưa thứ ba',
      highlights: [
        'Không có giảng viên, không có trường, không có đảo bên cạnh.',
      ],
    },
  ],
  volunteer: [
    {
      organization: 'Bà con ven biển',
      position: 'Người chia hạt giống',
      startDate: 'Sau ngày trở về',
      endDate: 'Mùa dưa kế tiếp',
      highlights: [
        'Tặng hạt dưa cho các làng gần biển, kèm cách trồng trên cát.',
        'Xây dựng cộng đồng người dùng từ con số không.',
      ],
    },
  ],
  skills: [
    { name: 'Marketing truyền sóng', level: 5 },
    { name: 'Khắc chữ lên dưa', level: 5 },
    { name: 'Xây dựng thương hiệu cá nhân', level: 5 },
    { name: 'Chọn giống', level: 4 },
    { name: 'Đọc thủy triều', level: 4 },
    { name: 'Khen quà của sếp', level: 1 },
  ],
  languages: [
    { language: 'Tiếng Việt', fluency: 'native' },
    { language: 'Tiếng thuyền buôn', fluency: 'intermediate' },
  ],
  awards: [
    { title: 'Được vua đón về và phục chức', awarder: 'Vua Hùng', date: 'Sau mùa dưa' },
  ],
  interests: ['Tắm biển', 'Ngắm chim', 'Ăn dưa'],
};
