import type { SampleProfile } from './types.ts';

export const HR_SAMPLE: SampleProfile = {
  title: 'CV Chuyên viên nhân sự',
  personal: {
    fullName: 'Phạm Ngọc Lan',
    title: 'Chuyên viên tuyển dụng và nhân sự',
    email: 'ngoclan.pham@example.com',
    phone: '0976 213 846',
    location: '16 Phan Đình Phùng, Quận Ba Đình, Hà Nội',
    dateOfBirth: '19/06/1995',
    gender: 'female',
    objective:
      'Trở thành HR Business Partner, đồng hành cùng các phòng ban trong tuyển dụng, đào tạo và giữ chân nhân tài.',
  },
  experience: [
    {
      company: 'Công ty Cổ phần Bán lẻ Phúc An',
      position: 'Chuyên viên tuyển dụng',
      location: 'Hà Nội',
      startDate: '2021-06',
      endDate: null,
      highlights: [
        'Tuyển 180+ nhân sự mỗi năm cho chuỗi 35 cửa hàng và khối văn phòng.',
        'Giảm thời gian tuyển dụng trung bình từ 30 xuống 18 ngày.',
        'Xây dựng chương trình hội nhập cho nhân viên mới, tỉ lệ nghỉ việc 3 tháng đầu giảm 25%.',
      ],
    },
    {
      company: 'Công ty TNHH Dịch vụ Nhân lực Bắc Việt',
      position: 'Nhân viên hành chính nhân sự',
      location: 'Hà Nội',
      startDate: '2018-03',
      endDate: '2021-05',
      highlights: [
        'Quản lý hồ sơ, hợp đồng lao động và bảo hiểm cho 300 nhân viên.',
        'Tổ chức 20+ sự kiện nội bộ và chương trình gắn kết hằng năm.',
      ],
    },
  ],
  education: [
    {
      institution: 'Trường Đại học Lao động – Xã hội',
      degree: 'Cử nhân',
      field: 'Quản trị nhân lực',
      startDate: '2013-09',
      endDate: '2017-06',
      gpa: '3.1 / 4.0',
      highlights: [],
    },
  ],
  skills: [
    { name: 'Tuyển dụng và phỏng vấn', level: 5 },
    { name: 'Luật lao động, bảo hiểm', level: 4 },
    { name: 'Xây dựng chương trình đào tạo', level: 4 },
    { name: 'Giao tiếp và lắng nghe', level: 5 },
    { name: 'Excel, phần mềm nhân sự', level: 3 },
  ],
  languages: [{ language: 'Tiếng Anh', fluency: 'intermediate', certification: 'TOEIC 700' }],
  certifications: [
    { title: 'Chứng chỉ Quản trị nhân sự thực hành', issuer: 'Trung tâm Đào tạo Doanh nhân Việt', date: '2020-11' },
  ],
  interests: ['Chạy bộ', 'Tình nguyện'],
};
