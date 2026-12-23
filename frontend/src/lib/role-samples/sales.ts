import type { SampleProfile } from './types.ts';

export const SALES_SAMPLE: SampleProfile = {
  title: 'CV Nhân viên kinh doanh',
  personal: {
    fullName: 'Trần Quốc Bảo',
    title: 'Nhân viên kinh doanh B2B',
    email: 'quocbao.tran@example.com',
    phone: '0903 418 275',
    location: '45 Lê Văn Sỹ, Quận 3, TP. Hồ Chí Minh',
    dateOfBirth: '14/08/1996',
    gender: 'male',
    objective:
      'Trở thành trưởng nhóm kinh doanh khu vực trong 3 năm tới, mở rộng tệp khách hàng doanh nghiệp và xây dựng quy trình bán hàng bài bản cho đội ngũ.',
  },
  experience: [
    {
      company: 'Công ty TNHH Thiết bị Văn phòng Lam Khê',
      position: 'Chuyên viên kinh doanh doanh nghiệp',
      location: 'TP. Hồ Chí Minh',
      startDate: '2022-03',
      endDate: null,
      highlights: [
        'Quản lý danh mục 60+ khách hàng doanh nghiệp tại khu vực Quận 1, 3 và Phú Nhuận.',
        'Đạt 118% chỉ tiêu doanh số năm 2024, tương đương 7,2 tỷ đồng.',
        'Mở mới 22 hợp đồng thuê máy in dài hạn nhờ chương trình chăm sóc sau bán.',
      ],
    },
    {
      company: 'Công ty Cổ phần Phân phối Bảo Châu Hưng',
      position: 'Nhân viên kinh doanh',
      location: 'TP. Hồ Chí Minh',
      startDate: '2019-07',
      endDate: '2022-02',
      highlights: [
        'Tìm kiếm và chăm sóc đại lý bán lẻ tại 4 quận nội thành.',
        'Được bình chọn nhân viên xuất sắc quý III/2021.',
      ],
    },
  ],
  education: [
    {
      institution: 'Trường Đại học Kinh tế TP. Hồ Chí Minh',
      degree: 'Cử nhân',
      field: 'Quản trị kinh doanh',
      startDate: '2015-09',
      endDate: '2019-06',
      gpa: '3.2 / 4.0',
      highlights: [],
    },
  ],
  skills: [
    { name: 'Đàm phán và chốt đơn', level: 5 },
    { name: 'Chăm sóc khách hàng doanh nghiệp', level: 4 },
    { name: 'Lập kế hoạch bán hàng', level: 4 },
    { name: 'Thuyết trình sản phẩm', level: 4 },
    { name: 'CRM (HubSpot, Bitrix24)', level: 3 },
    { name: 'Excel báo cáo doanh số', level: 3 },
  ],
  languages: [{ language: 'Tiếng Anh', fluency: 'intermediate', certification: 'TOEIC 650' }],
  awards: [
    { title: 'Nhân viên kinh doanh xuất sắc năm 2024', awarder: 'Thiết bị Văn phòng Lam Khê', date: '2025-01' },
  ],
  interests: ['Bóng đá', 'Đọc sách kinh doanh'],
};
