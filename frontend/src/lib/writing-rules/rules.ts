export type WritingRuleId = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6';

export interface WritingRule {
  id: WritingRuleId;
  title: { en: string; vi: string };
  text: { en: string; vi: string };
  /** One line for system prompts; keeps the clauses a writer must not miss. */
  brief: { en: string; vi: string };
}

/** The CV writing standard every writer (AI or human hint) follows. English is canonical. */
export const WRITING_RULES: readonly WritingRule[] = [
  {
    id: 'R1',
    title: { en: 'Honesty', vi: 'Trung thực' },
    text: {
      en: 'Never invent employers, titles, dates, degrees or numbers, and never inflate a role ("took part" never becomes "led"). When a number is missing, write a placeholder such as [X%] or [N customers] for the user to fill in.',
      vi: 'Không bịa công ty, chức danh, ngày tháng, bằng cấp hay số liệu, và không thổi phồng vai trò ("tham gia" không thành "dẫn dắt"). Thiếu số liệu thì để chỗ trống như [X%] hoặc [N khách hàng] cho người dùng tự điền.',
    },
    brief: {
      en: "Never invent employers, titles, dates, degrees or numbers, or inflate a role; when a number is missing, write a placeholder such as [X%] for the user to fill in.",
      vi: "Không bịa công ty, chức danh, ngày tháng, bằng cấp, số liệu hay thổi phồng vai trò; thiếu số liệu thì để chỗ trống như [X%] cho người dùng tự điền.",
    },
  },
  {
    id: 'R2',
    title: { en: 'Bullets', vi: 'Gạch đầu dòng' },
    text: {
      en: 'Use the XYZ shape: accomplished X, measured by Y, by doing Z. Start with an action verb. Quantify when possible but never force it; for roles that are hard to measure, state scope, frequency or scale instead. Keep each bullet to about two lines.',
      vi: 'Viết theo XYZ: đạt kết quả X, đo bằng Y, nhờ làm Z. Mở đầu bằng động từ hành động. Định lượng khi có thể nhưng không ép; nghề khó đo thì nêu phạm vi, tần suất hoặc quy mô. Mỗi gạch đầu dòng tối đa khoảng hai dòng.',
    },
    brief: {
      en: "XYZ shape (X, measured by Y, by doing Z), start with an action verb, quantify when possible but never force it, about two lines.",
      vi: "Viết theo XYZ (X, đo bằng Y, nhờ làm Z), mở đầu bằng động từ hành động, định lượng khi có thể nhưng không ép, khoảng hai dòng.",
    },
  },
  {
    id: 'R3',
    title: { en: 'Wording', vi: 'Từ ngữ' },
    text: {
      en: 'No self-praise without evidence (buzzwords such as "passionate", "results-driven", "năng động"). No overused AI-flavoured words such as "spearheaded", "leveraged", "seamless". No first person ("I", "my", "tôi") in bullets or the summary.',
      vi: 'Không tự khen khi không có bằng chứng (từ sáo rỗng như "năng động", "nhiệt huyết", "passionate"). Không dùng từ bị lạm dụng kiểu AI như "spearheaded", "leveraged", "giải pháp toàn diện". Không dùng ngôi thứ nhất ("tôi", "mình", "I") trong gạch đầu dòng hay phần tóm tắt.',
    },
    brief: {
      en: "No buzzwords (\"passionate\", \"năng động\"), no overused AI words (\"spearheaded\", \"leveraged\", \"seamless\"), no first person (\"I\", \"my\", \"tôi\") in bullets or the summary.",
      vi: "Không từ sáo rỗng (\"năng động\", \"passionate\"), không từ AI bị lạm dụng (\"spearheaded\", \"leveraged\"), không ngôi thứ nhất (\"tôi\", \"mình\", \"I\") trong gạch đầu dòng hay tóm tắt.",
    },
  },
  {
    id: 'R4',
    title: { en: 'Summary', vi: 'Tóm tắt' },
    text: {
      en: 'Two to four sentences: target role, years of experience, two or three strengths backed by evidence, and the direction sought. Never generic.',
      vi: 'Hai đến bốn câu: vị trí hướng tới, số năm kinh nghiệm, hai hoặc ba thế mạnh có bằng chứng, và hướng muốn phát triển. Không viết chung chung.',
    },
    brief: {
      en: "Two to four sentences: target role, years of experience, two or three evidenced strengths, direction sought; never generic.",
      vi: "Hai đến bốn câu: vị trí hướng tới, số năm kinh nghiệm, hai ba thế mạnh có bằng chứng, hướng phát triển; không chung chung.",
    },
  },
  {
    id: 'R5',
    title: { en: 'Skills', vi: 'Kỹ năng' },
    text: {
      en: 'List concrete tools and skills. Add a keyword from the job description only if the candidate really has it.',
      vi: 'Ghi công cụ và kỹ năng cụ thể. Chỉ thêm từ khóa trong mô tả công việc khi ứng viên thật sự có kỹ năng đó.',
    },
    brief: {
      en: "Concrete tools and skills; add a job-description keyword only if the candidate really has it.",
      vi: "Công cụ và kỹ năng cụ thể; chỉ thêm từ khóa trong mô tả công việc khi ứng viên thật sự có.",
    },
  },
  {
    id: 'R6',
    title: { en: 'Editing', vi: 'Cách sửa' },
    text: {
      en: "Write in the CV's own language, change only what was asked, keep every item id, and explain each change in one line.",
      vi: 'Viết bằng ngôn ngữ của CV, chỉ sửa phần được yêu cầu, giữ nguyên id của từng mục, và giải thích mỗi thay đổi trong một dòng.',
    },
    brief: {
      en: "Write in the CV's own language, change only what was asked, keep every item id, explain each change in one line.",
      vi: "Viết bằng ngôn ngữ của CV, chỉ sửa phần được yêu cầu, giữ nguyên id từng mục, giải thích mỗi thay đổi trong một dòng.",
    },
  },
];

export interface WritingExample {
  lang: 'vi' | 'en';
  bad: string;
  good: string;
}

export const WRITING_EXAMPLES: readonly WritingExample[] = [
  {
    lang: 'vi',
    bad: 'Chịu trách nhiệm chăm sóc khách hàng, năng động, chịu được áp lực cao',
    good: 'Xử lý trung bình 60 yêu cầu/ngày qua hotline và Zalo, giữ tỷ lệ hài lòng 95% trong 6 tháng',
  },
  {
    lang: 'en',
    bad: 'Responsible for customer support, passionate team player who works well under pressure',
    good: 'Resolved an average of 60 tickets a day by phone and chat, keeping satisfaction at 95% for 6 months',
  },
];
