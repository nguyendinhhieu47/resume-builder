import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync, deflateSync } from 'node:zlib';
import { CvContentSchema } from '../../../contracts/cv.contract.ts';
import { extractDocxText } from '../extract-docx.ts';
import { extractEmbeddedEzcvData } from '../extract-embedded.ts';
import { CvImportError, sanitizeImportedCvContent } from '../normalize-cv.ts';
import { parseJsonResume } from '../parse-json.ts';
import { parseResumeText } from '../parse-text.ts';
import { reconstructPdfPageLines, type PositionedPdfSpan } from '../pdf-layout.ts';
import { reviewImportedCv } from '../review-import.ts';

function buildMinimalZip(entries: Array<{ name: string; data: Uint8Array; compress?: boolean }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const method = entry.compress ? 8 : 0;
    const payload = entry.compress ? new Uint8Array(deflateRawSync(entry.data)) : entry.data;

    const local = new Uint8Array(30 + nameBytes.length + payload.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, method, true);
    lv.setUint32(18, payload.length, true);
    lv.setUint32(22, entry.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(payload, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, method, true);
    cv.setUint32(20, payload.length, true);
    cv.setUint32(24, entry.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + centralSize + 22);
  let cursor = 0;
  for (const part of localParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  out.set(eocd, cursor);
  return out;
}

test('parseJsonResume repairs invalid UUIDs, invalid emails, and migrates legacy social links', () => {
  const raw = JSON.stringify({
    title: 'Imported Native CV',
    templateId: 'modern-split',
    content: {
      personalInfo: {
        fullName: 'Nguyen Van An',
        title: 'Backend Engineer',
        email: 'not-an-email',
        linkedin: 'linkedin.com/in/nguyenvanan',
        github: 'https://github.com/nguyenvanan',
      },
      experience: [
        {
          id: 'bad-id-123',
          company: 'Acme Corp',
          position: 'Go Engineer',
          startDate: '2022-01',
          endDate: null,
          isCurrentRole: true,
          highlights: ['Built APIs'],
        },
      ],
      education: [],
      skills: [{ name: 'Backend', keywords: ['Go', 'PostgreSQL'] }],
      projects: [],
    },
  });

  const draft = parseJsonResume(raw);
  assert.equal(draft.sourceFormat, 'ezcv-json');
  assert.equal(draft.templateId, 'modern-split');
  assert.equal(draft.content.personalInfo.email, '');
  assert.equal(draft.content.profiles.length, 2);
  assert.equal(draft.content.profiles[0].network, 'LinkedIn');
  assert.equal(draft.content.profiles[1].network, 'GitHub');
  assert.notEqual(draft.content.experience[0].id, 'bad-id-123');

  const validated = CvContentSchema.safeParse(draft.content);
  assert.equal(validated.success, true);
});

test('parseJsonResume converts standard JSON Resume across all sections cleanly', () => {
  const raw = JSON.stringify({
    basics: {
      name: 'Alex Chen',
      label: 'Staff Platform Engineer',
      email: 'alex@example.com',
      phone: '+1 415 555 0100',
      url: 'https://alexchen.dev',
      location: { city: 'San Francisco', region: 'CA' },
      summary: 'Distributed systems architect.',
      profiles: [{ network: 'GitHub', username: 'alexchen', url: 'https://github.com/alexchen' }],
    },
    work: [
      {
        name: 'CloudScale',
        position: 'Staff Engineer',
        startDate: '2021-04',
        highlights: ['Cut P99 latency by 45%'],
      },
    ],
    education: [
      {
        institution: 'UC Berkeley',
        studyType: 'B.S.',
        area: 'Computer Science',
        startDate: '2014-09',
        endDate: '2018-05',
        score: '3.9',
      },
    ],
    skills: [{ name: 'Systems', level: 'Expert', keywords: ['Go', 'Kubernetes'] }],
    projects: [{ name: 'TraceRouter', description: 'Zero-copy router', keywords: ['Go'] }],
    languages: [{ language: 'English', fluency: 'Native' }],
    certificates: [{ name: 'CKA', issuer: 'CNCF', date: '2023' }],
    awards: [{ title: 'Hackathon Winner', awarder: 'CloudConf', date: '2022' }],
    volunteer: [{ organization: 'CodeClub', position: 'Mentor', startDate: '2020' }],
    interests: [{ name: 'Open Source', keywords: ['Rust', 'Compilers'] }],
    references: [{ name: 'Jane Doe', position: 'VP Eng', company: 'CloudScale', reference: 'Top performer' }],
  });

  const draft = parseJsonResume(raw);
  assert.equal(draft.sourceFormat, 'json-resume');
  assert.equal(draft.content.personalInfo.fullName, 'Alex Chen');
  assert.equal(draft.content.experience[0].isCurrentRole, true);
  assert.equal(draft.content.education[0].gpa, '3.9');
  assert.equal(draft.content.certifications?.length, 1);
  assert.equal(draft.content.awards?.length, 1);
  assert.equal(draft.content.volunteer?.length, 1);
  assert.equal(draft.content.interests?.length, 1);
  assert.equal(draft.content.references?.length, 1);

  const validated = CvContentSchema.safeParse(draft.content);
  assert.equal(validated.success, true);
});

test('both links of a project come back from the data of an EzCV file', () => {
  const projects = [{ name: 'Harbour', url: 'https://harbour.example.com', sourceUrl: 'github.com/an/harbour' }];
  const content = sanitizeImportedCvContent({ personalInfo: { fullName: 'An' }, projects });
  assert.deepEqual(content.projects.map(({ url, sourceUrl }) => [url, sourceUrl]), [['https://harbour.example.com', 'github.com/an/harbour']]);
  assert.equal(CvContentSchema.safeParse(content).success, true);
});

test('parseResumeText parses English Markdown resume with wrapped bullets and GPA', () => {
  const md = `# Jane Smith
Senior Product Engineer
jane.smith@example.com | +1 650 555 0199 | Seattle, WA | https://github.com/janesmith | https://janesmith.io

## Summary
Product-focused engineer with 6 years shipping full-stack TypeScript & Go web apps.

## Experience
### Senior Software Engineer — Stripe (03/2022 - Present)
- Scaled checkout webhooks to 40k req/s with zero dropped events
  across multi-region Kubernetes clusters
- Reduced build times by 52%

## Education
### University of Washington — B.S. in Computer Science (2015 - 2019) · GPA: 3.85/4.0

## Skills
- **Languages**: TypeScript, Go, SQL
- **Cloud**: Docker, Kubernetes, PostgreSQL

## Projects
### EzCV Exporter (Go, React, WASM)
Client-side resume PDF compiler.
- Compiled A4 templates under 120ms

## Languages
- English: Native
- Japanese: Intermediate (JLPT N3)
`;

  const draft = parseResumeText(md, { sourceFormat: 'markdown' });
  assert.equal(draft.detectedLanguage, 'en');
  assert.equal(draft.content.personalInfo.fullName, 'Jane Smith');
  assert.equal(draft.content.personalInfo.email, 'jane.smith@example.com');
  assert.equal(draft.content.personalInfo.website, 'https://janesmith.io');
  assert.equal(draft.content.profiles[0].network, 'GitHub');
  assert.equal(draft.content.experience.length, 1);
  assert.equal(draft.content.experience[0].isCurrentRole, true);
  assert.match(draft.content.experience[0].highlights[0], /multi-region Kubernetes clusters$/);
  assert.equal(draft.content.education[0].gpa, '3.85/4.0');
  assert.equal(draft.content.skills.length, 2);
  assert.equal(draft.content.projects[0].technologies.includes('WASM'), true);
  assert.equal(draft.content.languages?.[1].certification, 'JLPT N3');

  const validated = CvContentSchema.safeParse(draft.content);
  assert.equal(validated.success, true);
});

test('parseResumeText parses Vietnamese CV headings and Hiện tại current role', () => {
  const viText = `Trần Minh Quân
Kỹ sư Phần mềm Backend
quan.tran@example.com | +84 912 345 678 | Hà Nội | https://linkedin.com/in/quantran

Kinh nghiệm làm việc
Senior Golang Developer — TechViet | 05/2023 - Hiện tại
- Thiết kế hệ thống microservices xử lý 50.000 yêu cầu/giây
- Tối ưu truy vấn PostgreSQL giảm 40% độ trễ

Học vấn
Đại học Bách khoa Hà Nội — Kỹ sư Công nghệ thông tin (2016 - 2021)

Kỹ năng chuyên môn
Ngôn ngữ: Go, TypeScript, SQL
Hạ tầng: PostgreSQL, Docker, Kubernetes

Ngoại ngữ
Tiếng Anh: Thành thạo (IELTS 7.5)
`;

  const draft = parseResumeText(viText, { sourceFormat: 'text' });
  assert.equal(draft.detectedLanguage, 'vi');
  assert.equal(draft.warnings.length, 0);
  assert.equal(draft.content.personalInfo.fullName, 'Trần Minh Quân');
  assert.equal(draft.content.experience[0].isCurrentRole, true);
  assert.equal(draft.content.experience[0].endDate, null);
  assert.equal(draft.content.languages?.[0].fluency, 'fluent');
  assert.equal(draft.content.languages?.[0].certification, 'IELTS 7.5');

  const validated = CvContentSchema.safeParse(draft.content);
  assert.equal(validated.success, true);
});

test('parseResumeText preserves unstructured text in summary with low_structure warning', () => {
  const raw = `Le Hoang Nam
nam.le@example.com
Experienced logistics coordinator with 5 years managing warehouse operations and vendor SLAs across Vietnam.`;

  const draft = parseResumeText(raw);
  assert.equal(draft.warnings.includes('low_structure'), true);
  assert.match(draft.content.personalInfo.summary || '', /logistics coordinator/i);
  assert.equal(CvContentSchema.safeParse(draft.content).success, true);
});

test('extractDocxText reads word/document.xml for both stored and deflate-raw ZIP entries', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Pham Thu Ha</w:t></w:r></w:p>
    <w:p><w:r><w:t>Experience</w:t></w:r></w:p>
    <w:p><w:r><w:t>Product Designer &amp; Researcher</w:t></w:r><w:r><w:tab/><w:t>2022 - Present</w:t></w:r></w:p>
  </w:body>
</w:document>`;
  const xmlBytes = new TextEncoder().encode(xml);

  const storedZip = buildMinimalZip([{ name: 'word/document.xml', data: xmlBytes, compress: false }]);
  const compressedZip = buildMinimalZip([
    { name: '[Content_Types].xml', data: new TextEncoder().encode('<Types/>'), compress: true },
    { name: 'word/document.xml', data: xmlBytes, compress: true },
  ]);

  const storedText = await extractDocxText(storedZip);
  const compressedText = await extractDocxText(compressedZip);

  assert.match(storedText, /Pham Thu Ha/);
  assert.match(storedText, /Product Designer & Researcher\s+2022 - Present/);
  assert.equal(compressedText, storedText);

  await assert.rejects(
    () => extractDocxText(new Uint8Array([1, 2, 3, 4])),
    (err: unknown) => err instanceof CvImportError && err.code === 'DOCX_INVALID'
  );
});

test('extractDocxText keeps the bullets of a Word list, so a job after it is not taken for one', async () => {
  const item = (text: string, properties = '') => `<w:p><w:pPr>${properties}</w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`;
  const list = '<w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="3"/></w:numPr>';
  const xml = `<w:document><w:body>${[
    item('Lê Minh Khuê', '<w:pStyle w:val="Title"/>'),
    item('Kinh nghiệm làm việc', '<w:pStyle w:val="Heading1"/><w:numPr><w:numId w:val="1"/></w:numPr>'),
    item('Trưởng nhóm Tuyển dụng'), item('Công ty Sao Mai'), item('03/2019 - Hiện tại'),
    item('Tuyển 320 công nhân', list), item('Lập báo cáo', '<w:pStyle w:val="ListBullet"/>'),
    item('Nhân viên Hành chính'), item('Công ty Gió Biển'), item('06/2016 - 02/2019'),
    item('Quản lý hồ sơ', list), item('Không phải mục danh sách', '<w:numPr><w:numId w:val="0"/></w:numPr>'),
  ].join('')}</w:body></w:document>`;
  const text = await extractDocxText(buildMinimalZip([{ name: 'word/document.xml', data: new TextEncoder().encode(xml) }]));
  assert.match(text, /^Lê Minh Khuê\nKinh nghiệm làm việc\nTrưởng nhóm/);
  assert.match(text, /\n• Tuyển 320 công nhân\n• Lập báo cáo\nNhân viên/);
  assert.match(text, /\nKhông phải mục danh sách$/);
  const { experience } = parseResumeText(text, { sourceFormat: 'docx' }).content;
  assert.deepEqual(experience.map(({ position, company }) => [position, company]), [
    ['Trưởng nhóm Tuyển dụng', 'Công ty Sao Mai'], ['Nhân viên Hành chính', 'Công ty Gió Biển'],
  ]);
});

test('extractEmbeddedEzcvData extracts FlateDecode forme-data.json from Forme PDF bytes', async () => {
  const payload = {
    format: 'ezcv-resume',
    version: 1,
    title: 'Nguyen Dinh Hieu CV',
    templateId: 'harvard-ats-clean',
    content: {
      personalInfo: { fullName: 'Nguyen Dinh Hieu', title: 'Backend Developer', email: 'hieu@example.com' },
      experience: [],
      education: [],
      skills: [],
      projects: [],
    },
  };
  const compressed = deflateSync(Buffer.from(JSON.stringify(payload), 'utf-8'));
  const head = Buffer.from(
    '%PDF-1.7\n1 0 obj\n<< /Type /Filespec /F (forme-data.json) /EF << /F 2 0 R >> >>\nendobj\n' +
      `2 0 obj\n<< /Type /EmbeddedFile /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`,
    'latin1'
  );
  const tail = Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1');
  const pdfBytes = new Uint8Array(Buffer.concat([head, compressed, tail]));

  const extracted = await extractEmbeddedEzcvData(pdfBytes);
  assert.deepEqual(extracted, payload);

  const nonFormePdf = new Uint8Array(Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF', 'latin1'));
  assert.equal(await extractEmbeddedEzcvData(nonFormePdf), null);
});

test('extractEmbeddedEzcvData keeps the last byte of the data when it looks like the end of a line', async () => {
  let payload: object;
  let data: Buffer;
  let count = 0;
  do {
    payload = { format: 'ezcv-resume', content: { personalInfo: { fullName: 'a'.repeat(++count) } } };
    data = deflateSync(Buffer.from(JSON.stringify(payload), 'utf-8'));
  } while (data.at(-1) !== 0x0d);

  const pdfWith = (length: string, lineEnd = '\n') =>
    new Uint8Array(
      Buffer.concat([
        Buffer.from(
          '%PDF-1.7\n1 0 obj\n<< /Type /Filespec /F (forme-data.json) /EF << /F 2 0 R >> >>\nendobj\n' +
            `2 0 obj\n<< /Type /EmbeddedFile ${length} /Filter /FlateDecode >>\nstream\n`,
          'latin1'
        ),
        data,
        Buffer.from(`${lineEnd}endstream\nendobj\n3 0 obj\n${data.length}\nendobj\n%%EOF`, 'latin1'),
      ])
    );
  assert.deepEqual(await extractEmbeddedEzcvData(pdfWith(`/Length ${data.length}`)), payload, 'length in place');
  assert.deepEqual(await extractEmbeddedEzcvData(pdfWith('/Length 3 0 R')), payload, 'length in an object of its own');
  assert.deepEqual(await extractEmbeddedEzcvData(pdfWith(`/Length ${data.length}`, '')), payload, 'no line end');
  // A length that is wrong or missing: the end of the stream is looked for, as before.
  assert.deepEqual(await extractEmbeddedEzcvData(pdfWith('/Length 7', '\r\n')), payload, 'wrong length');
  assert.deepEqual(await extractEmbeddedEzcvData(pdfWith('/Length 9 0 R', '\r\n')), payload, 'length not found');
  assert.deepEqual(await extractEmbeddedEzcvData(pdfWith('', '\r\n')), payload, 'no length');
});

test('reconstructPdfPageLines + parseResumeText matches EzCV Harvard ATS PDF geometry accurately', () => {
  const page1: PositionedPdfSpan[] = [
    { x: 200, y: 777, width: 195, height: 19, text: 'NGUYEN DINH HIEU' },
    { x: 252, y: 756, width: 91, height: 11, text: 'Backend Developer' },
    {
      x: 100,
      y: 740,
      width: 395,
      height: 9,
      text: 'nguyendinhhieu47dev@gmail.com • +84 819 530 009 • Nha Trang, Vietnam • GitHub: @nguyendinhhieu47',
    },
    { x: 45, y: 698, width: 116, height: 11, text: 'TECHNICAL SKILLS' },
    { x: 45, y: 677, width: 47, height: 10, text: 'Languages:' },
    { x: 94, y: 677, width: 171, height: 10, text: 'Golang, Java, PHP, TypeScript, SQL, Python' },
    { x: 45, y: 575, width: 118, height: 11, text: 'WORK EXPERIENCE' },
    { x: 45, y: 553, width: 87, height: 11, text: 'Backend Developer' },
    { x: 457, y: 553, width: 93, height: 11, text: '2025-06-01 – Present' },
    { x: 45, y: 538, width: 53, height: 10, text: 'FPT Software' },
    { x: 474, y: 538, width: 77, height: 10, text: 'Nha Trang, Vietnam' },
    { x: 49, y: 523, width: 3, height: 10, text: '•' },
    { x: 57, y: 523, width: 497, height: 10, text: 'Engineered scalable backend services using Golang' },
    { x: 57, y: 510, width: 116, height: 10, text: 'for enterprise client platforms.' },
    { x: 45, y: 404, width: 118, height: 11, text: 'Backend Developer Intern' },
    { x: 442, y: 404, width: 108, height: 11, text: '2024-12-01 – 2025-01-31' },
    { x: 45, y: 390, width: 37, height: 10, text: 'SweetSoft' },
    { x: 474, y: 390, width: 77, height: 10, text: 'Nha Trang, Vietnam' },
    { x: 49, y: 374, width: 3, height: 10, text: '•' },
    { x: 57, y: 374, width: 348, height: 10, text: 'Developed backend modules using PHP (Laravel) and MySQL.' },
    { x: 45, y: 329, width: 135, height: 11, text: 'TECHNICAL PROJECTS' },
    { x: 45, y: 306, width: 262, height: 11, text: 'EzCV — AI-Native ATS Resume Builder & MCP Platform' },
    { x: 347, y: 307, width: 203, height: 10, text: 'https://github.com/nguyendinhhieu47/resume-builder' },
    {
      x: 45,
      y: 292,
      width: 452,
      height: 10,
      text: 'Tech Stack & Architecture: Golang, PostgreSQL, Next.js 16, TypeScript, Docker',
    },
    { x: 45, y: 276, width: 513, height: 10, text: 'Full-stack open-source resume builder.' },
    { x: 49, y: 247, width: 3, height: 10, text: '•' },
    { x: 57, y: 247, width: 504, height: 10, text: 'Architected a 4-layer DDD Go backend.' },
    { x: 45, y: 147, width: 70, height: 11, text: 'EDUCATION' },
    { x: 45, y: 124, width: 201, height: 11, text: 'Bachelor of Science, Information Technology' },
    { x: 442, y: 124, width: 108, height: 11, text: '2021-09-01 – 2025-06-30' },
    { x: 45, y: 110, width: 83, height: 10, text: 'Nha Trang University' },
    { x: 492, y: 110, width: 59, height: 10, text: 'GPA: 3.42 / 4.0' },
    { x: 45, y: 80, width: 176, height: 11, text: 'CERTIFICATIONS & LICENSES' },
  ];
  const page2: PositionedPdfSpan[] = [
    { x: 45, y: 786, width: 182, height: 11, text: 'Claude Certified Architect - Professional' },
    { x: 531, y: 787, width: 19, height: 10, text: '2026' },
    { x: 45, y: 772, width: 38, height: 10, text: 'Anthropic' },
    { x: 211, y: 772, width: 339, height: 10, text: 'Enterprise-scale Claude architecture and governance.' },
    { x: 45, y: 710, width: 74, height: 11, text: 'LANGUAGES' },
    { x: 45, y: 689, width: 50, height: 10, text: 'Vietnamese:' },
    { x: 97, y: 689, width: 25, height: 10, text: 'Native' },
    { x: 134, y: 689, width: 34, height: 10, text: 'English:' },
    { x: 171, y: 689, width: 135, height: 10, text: 'Professional Working (TOEIC 600)' },
    { x: 45, y: 62, width: 147, height: 9, text: 'Nguyen Dinh Hieu — Confidential Resume' },
    { x: 427, y: 62, width: 124, height: 9, text: 'Harvard ATS Standard · Page 2 of 2' },
  ];

  const text = [
    reconstructPdfPageLines(page1, 595.28, 841.89).join('\n'),
    reconstructPdfPageLines(page2, 595.28, 841.89).join('\n'),
  ].join('\n\n');

  const draft = parseResumeText(text, { fallbackTitle: 'nguyen-dinh-hieu', sourceFormat: 'pdf' });

  assert.equal(draft.content.personalInfo.fullName, 'NGUYEN DINH HIEU');
  assert.equal(draft.content.profiles[0].network, 'GitHub');
  assert.equal(draft.content.profiles[0].username, 'nguyendinhhieu47');
  assert.equal(draft.content.profiles[0].url, 'https://github.com/nguyendinhhieu47');

  assert.equal(draft.content.experience.length, 2);
  assert.equal(draft.content.experience[0].company, 'FPT Software');
  assert.equal(draft.content.experience[0].position, 'Backend Developer');
  assert.equal(draft.content.experience[0].location, 'Nha Trang, Vietnam');
  assert.equal(draft.content.experience[0].startDate, '2025-06-01');
  assert.equal(draft.content.experience[0].isCurrentRole, true);
  assert.equal(draft.content.experience[1].startDate, '2024-12-01');
  assert.equal(draft.content.experience[1].endDate, '2025-01-31');

  assert.equal(draft.content.projects[0].url, 'https://github.com/nguyendinhhieu47/resume-builder');
  assert.equal(draft.content.projects[0].technologies.includes('PostgreSQL'), true);
  assert.equal(draft.content.projects[0].description, 'Full-stack open-source resume builder.');

  assert.equal(draft.content.education[0].institution, 'Nha Trang University');
  assert.equal(draft.content.education[0].degree, 'Bachelor of Science');
  assert.equal(draft.content.education[0].field, 'Information Technology');
  assert.equal(draft.content.education[0].startDate, '2021-09-01');
  assert.equal(draft.content.education[0].endDate, '2025-06-30');
  assert.equal(draft.content.education[0].gpa, '3.42/4.0');

  assert.equal(draft.content.certifications?.length, 1);
  assert.equal(draft.content.certifications?.[0].title, 'Claude Certified Architect - Professional');
  assert.equal(draft.content.certifications?.[0].issuer, 'Anthropic');
  assert.equal(draft.content.certifications?.[0].date, '2026');

  assert.equal(draft.content.languages?.length, 2);
  assert.equal(draft.content.languages?.[0].language, 'Vietnamese');
  assert.equal(draft.content.languages?.[0].fluency, 'native');
  assert.equal(draft.content.languages?.[1].language, 'English');
  assert.equal(draft.content.languages?.[1].certification, 'TOEIC 600');

  assert.deepEqual(draft.review?.notImported, []);
  assert.equal(draft.review?.missingContact, false);
  assert.equal(CvContentSchema.safeParse(draft.content).success, true);
});

test('reconstructPdfPageLines separates two-column body spans without interleaving', () => {
  const twoColSpans: PositionedPdfSpan[] = [
    { x: 180, y: 780, width: 220, height: 18, text: 'Alex Morgan' },
    { x: 40, y: 660, width: 70, height: 11, text: 'SKILLS' },
    { x: 40, y: 640, width: 90, height: 10, text: 'Go, Rust' },
    { x: 40, y: 620, width: 80, height: 10, text: 'PostgreSQL' },
    { x: 40, y: 600, width: 75, height: 11, text: 'LANGUAGES' },
    { x: 40, y: 580, width: 85, height: 10, text: 'English' },
    { x: 240, y: 660, width: 95, height: 11, text: 'EXPERIENCE' },
    { x: 240, y: 640, width: 180, height: 10, text: 'Staff Engineer — Acme' },
    { x: 240, y: 620, width: 240, height: 10, text: '2022-01 – Present' },
    { x: 240, y: 600, width: 260, height: 10, text: '• Built distributed storage cluster.' },
    { x: 240, y: 580, width: 240, height: 10, text: '• Cut latency by 40%.' },
  ];

  const lines = reconstructPdfPageLines(twoColSpans, 595, 842);
  assert.equal(lines[0], 'Alex Morgan');
  const skillsIdx = lines.indexOf('SKILLS');
  const expIdx = lines.indexOf('EXPERIENCE');
  assert.ok(skillsIdx >= 0 && expIdx > skillsIdx);
  assert.ok(lines.indexOf('English') < expIdx);
});

test('reviewImportedCv flags unplaced lines that did not land in structured sections', () => {
  const draft = parseResumeText(`Tran Thi Mai
mai.tran@example.com

Summary
Product manager with 4 years in fintech.`);

  const review = reviewImportedCv(draft.content, [
    'Tran Thi Mai',
    'mai.tran@example.com',
    'Product manager with 4 years in fintech.',
    'Published 3 whitepapers on Open Banking in 2024.',
  ]);

  assert.equal(review.missingContact, false);
  assert.deepEqual(review.notImported, ['Published 3 whitepapers on Open Banking in 2024.']);
});

test('an import has no characters that the database refuses', () => {
  const nul = String.fromCharCode(0);
  const bad = (text: string) => text.includes(nul) || !text.isWellFormed();
  const fromText = parseResumeText(
    `Nguyễn Văn A\nKế toán\na@b.co\n\nSUMMARY\nBuilt e${nul}cient systems \ud83d for ten years in the bank sector 😀.\n\nEXPERIENCE\nAcme — Engineer\n01/2020 - 05/2022\n- Wrote so${nul}ware for the team`,
    { sourceFormat: 'pdf', fallbackTitle: `CV${nul}` },
  );
  const fromJson = parseJsonResume(
    JSON.stringify({ basics: { name: `A${nul}n`, summary: 'x\ud83d 😀' }, work: [{ name: 'Acme', highlights: [`a${nul}b`] }] }),
    `Tệp${nul}`,
  );
  const native = parseJsonResume(
    JSON.stringify({ title: `CV${nul}`, designConfig: { sectionTitles: { skills: `K${nul}n` } }, content: { personalInfo: { fullName: `B${nul}` } } }),
  );
  for (const draft of [fromText, fromJson, native]) {
    const texts: string[] = [];
    JSON.stringify(draft, (_key, value) => (typeof value === 'string' ? (texts.push(value), value) : value));
    assert.deepEqual(texts.filter(bad), []);
  }
  assert.equal(fromJson.content.personalInfo.fullName, 'An');
  assert.equal(fromJson.content.personalInfo.summary?.includes('😀'), true, 'a whole emoji stays');
  assert.ok(JSON.stringify(fromText.content).includes('ecient systems'));
});
