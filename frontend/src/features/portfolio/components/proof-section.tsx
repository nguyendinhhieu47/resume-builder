import React from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';

interface ProofSectionProps {
  onNavigate: (page: 'portfolio' | 'blog', hash?: string) => void;
  onReadArticle: (id: string) => void;
}

const FEATURED_ARTICLES = [
  {
    id: '1',
    num: '01',
    category: 'ATS Engineering',
    title: 'Cách các hệ thống ATS (Workday, Greenhouse) phân tích CV của kỹ sư',
    desc: 'Tìm hiểu lý do CV 2 cột hay bị lỗi đọc thứ tự và cách bố cục 1 cột chuẩn Harvard tối ưu tỷ lệ qua vòng lọc.',
  },
  {
    id: '2',
    num: '02',
    category: 'Resume Writing',
    title: 'Công thức Google XYZ: Viết bullet kinh nghiệm thuyết phục Tech Lead',
    desc: 'Chuyển hóa mô tả công việc thụ động thành thành tích có số liệu cụ thể để tăng 3x cơ hội nhận phỏng vấn.',
  },
  {
    id: '3',
    num: '03',
    category: 'JD Matching',
    title: 'So khớp ngữ nghĩa JD & CV: Khắc phục lỗ hổng từ khóa trước khi nộp hồ sơ',
    desc: 'Cách đọc đúng yêu cầu cốt lõi trong tin tuyển dụng IT và lồng ghép kỹ năng tự nhiên không nhồi nhét.',
  },
];

export function ProofSection({ onNavigate, onReadArticle }: ProofSectionProps) {
  const t = useTranslations('editorial.deepDives');

  return (
    <section className="section section-container" id="blog-preview">
      <div className="proof-header">
        <div>
          <span className="features-intro__label">{t('sectionBadge')}</span>
          <h2 className="proof-header__title">{t('sectionTitle')}</h2>
        </div>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => onNavigate('blog')}
        >
          <span>Xem tất cả bài viết</span>
          <ArrowRight size={16} />
        </button>
      </div>

      <div className="proof-grid">
        {FEATURED_ARTICLES.map((article) => (
          <article
            key={article.id}
            className="proof-card"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              onNavigate('blog');
              onReadArticle(article.id);
            }}
          >
            <div>
              <div className="proof-card__top">
                <span className="proof-card__category">{article.category}</span>
                <span className="proof-card__num">{article.num}</span>
              </div>
              <h3 className="proof-card__title">{article.title}</h3>
              <p className="proof-card__desc">{article.desc}</p>
            </div>
            <span className="proof-card__read">
              <span>{t('read')}</span>
              <ArrowRight size={14} />
            </span>
          </article>
        ))}
      </div>
    </section>
  );
}
