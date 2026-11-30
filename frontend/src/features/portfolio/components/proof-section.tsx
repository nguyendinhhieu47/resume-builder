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
    category: 'ATS Basics',
    title: 'Cách hệ thống lọc hồ sơ (ATS) đọc hiểu CV của bạn',
    desc: 'Tìm hiểu vì sao bố cục 2 cột dễ bị rối thứ tự chữ và cách trình bày 1 cột giúp nhà tuyển dụng lẫn hệ thống đọc chính xác hơn.',
  },
  {
    id: '2',
    num: '02',
    category: 'Resume Writing',
    title: 'Cách viết mô tả kinh nghiệm rõ ràng bằng kết quả thực tế',
    desc: 'Chuyển các gạch đầu dòng chung chung thành thành tích cụ thể, dễ hiểu để người đọc nhanh chóng nắm được đóng góp của bạn.',
  },
  {
    id: '3',
    num: '03',
    category: 'JD Matching',
    title: 'Đối chiếu CV với mô tả công việc trước khi ứng tuyển',
    desc: 'Cách nhận ra các kỹ năng quan trọng trong tin tuyển dụng và bổ sung tự nhiên vào CV mà không cần nhồi nhét từ khóa.',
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
