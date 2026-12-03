import React from 'react';
import { useTranslations } from 'next-intl';
import {
  FileText,
  CheckCircle2,
  Sparkles,
  Search,
  ScanLine,
  Zap,
} from 'lucide-react';

export function FeaturesSection() {
  const t = useTranslations('editorial.features');

  return (
    <section className="section section-container" id="features">
      {/* Intro block */}
      <div className="features-intro">
        <span className="features-intro__label">{t('introLabel')}</span>
        <h2 className="features-intro__heading">
          {t('introHeading')} <span className="serif-italic">{t('introHeadingAccent')}</span> {t('introHeadingSuffix')}
        </h2>
        <p className="features-intro__desc">
          {t('introDesc')}
        </p>
      </div>

      {/* Feature grid (2 columns, ArtCraft style) */}
      <div className="features-grid grid-2">
        {/* Feature 01: ATS CV Builder */}
        <div className="feature-card prism-rim prism-rim--inset">
          <div className="feature-card__header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <FileText size={14} strokeWidth={1.8} />
              <span>{t('f1Label')}</span>
            </span>
            <span>01</span>
          </div>
          <div className="feature-card__media">
            <svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%' }}>
              <rect width="400" height="240" fill="var(--bg-sunken)" />
              {/* A4 Sheet representation */}
              <rect x="80" y="16" width="240" height="208" fill="var(--bg-primary)" stroke="var(--border-primary)" strokeWidth="1" />
              {/* Header Name & Contact */}
              <rect x="130" y="30" width="140" height="9" fill="var(--text-primary)" />
              <rect x="110" y="45" width="180" height="4" fill="var(--text-tertiary)" />
              {/* Section Line: Education */}
              <line x1="95" y1="58" x2="305" y2="58" stroke="var(--border-primary)" strokeWidth="1" />
              <rect x="95" y="65" width="80" height="5" fill="var(--text-primary)" />
              <rect x="95" y="75" width="190" height="3" fill="var(--text-secondary)" />
              <rect x="95" y="82" width="160" height="3" fill="var(--text-tertiary)" />
              {/* Section Line: Experience */}
              <line x1="95" y1="96" x2="305" y2="96" stroke="var(--border-primary)" strokeWidth="1" />
              <rect x="95" y="103" width="110" height="5" fill="var(--text-primary)" />
              <rect x="95" y="113" width="195" height="3" fill="var(--text-secondary)" />
              <rect x="95" y="120" width="205" height="3" fill="var(--text-tertiary)" />
              <rect x="95" y="127" width="170" height="3" fill="var(--text-tertiary)" />
              {/* Section Line: Projects */}
              <line x1="95" y1="141" x2="305" y2="141" stroke="var(--border-primary)" strokeWidth="1" />
              <rect x="95" y="148" width="90" height="5" fill="var(--text-primary)" />
              <rect x="95" y="158" width="185" height="3" fill="var(--text-secondary)" />
              <rect x="95" y="165" width="195" height="3" fill="var(--text-tertiary)" />
              {/* Verified Badge */}
              <rect x="180" y="188" width="135" height="24" fill="var(--interactive-bg)" stroke="var(--border-primary)" />
              <text x="247" y="204" fill="var(--interactive-text)" fontFamily="var(--p-font-mono)" fontSize="9" fontWeight="bold" textAnchor="middle">100% ATS PARSEABLE</text>
            </svg>
          </div>
          <div className="feature-card__body">
            <h3 className="feature-card__title">{t('f1Title')}</h3>
            <p className="feature-card__desc">
              {t('f1Desc')}
            </p>
          </div>
        </div>

        {/* Feature 02: Real-time CV Review & Scoring */}
        <div className="feature-card prism-rim prism-rim--inset">
          <div className="feature-card__header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <CheckCircle2 size={14} strokeWidth={1.8} />
              <span>{t('f2Label')}</span>
            </span>
            <span>02</span>
          </div>
          <div className="feature-card__media">
            <svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%' }}>
              <rect width="400" height="240" fill="var(--bg-sunken)" />
              {/* Score Banner Box: x=30 to 370 */}
              <rect x="30" y="24" width="340" height="48" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
              <text x="45" y="44" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="10" fontWeight="bold">OVERALL ATS READINESS</text>
              <text x="45" y="59" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="8">VERIFIED AGAINST INDUSTRY CRITERIA</text>
              <text x="355" y="54" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="18" fontWeight="bold" textAnchor="end">94/100</text>
              
              {/* Metric 1 */}
              <rect x="30" y="82" width="340" height="32" fill="var(--bg-primary)" stroke="var(--border-secondary)" strokeWidth="1" />
              <text x="45" y="102" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9">Google XYZ Formula (Metric + Outcome)</text>
              <text x="355" y="102" fill="var(--p-status-nominal)" fontFamily="var(--p-font-mono)" fontSize="9" fontWeight="bold" textAnchor="end">PASS</text>
              
              {/* Metric 2 */}
              <rect x="30" y="122" width="340" height="32" fill="var(--bg-primary)" stroke="var(--border-secondary)" strokeWidth="1" />
              <text x="45" y="142" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9">Strong Action Verbs (Engineered, Scaled)</text>
              <text x="355" y="142" fill="var(--p-status-nominal)" fontFamily="var(--p-font-mono)" fontSize="9" fontWeight="bold" textAnchor="end">98%</text>
              
              {/* Metric 3 */}
              <rect x="30" y="162" width="340" height="32" fill="var(--bg-primary)" stroke="var(--border-secondary)" strokeWidth="1" />
              <text x="45" y="182" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9">Layout Compliance (Single Column A4)</text>
              <text x="355" y="182" fill="var(--p-status-nominal)" fontFamily="var(--p-font-mono)" fontSize="9" fontWeight="bold" textAnchor="end">100%</text>
            </svg>
          </div>
          <div className="feature-card__body">
            <h3 className="feature-card__title">{t('f2Title')}</h3>
            <p className="feature-card__desc">
              {t('f2Desc')}
            </p>
          </div>
        </div>

        {/* Feature 03: JD-CV Semantic Matcher */}
        <div className="feature-card prism-rim prism-rim--inset">
          <div className="feature-card__header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <Sparkles size={14} strokeWidth={1.8} />
              <span>{t('f3Label')}</span>
            </span>
            <span>03</span>
          </div>
          <div className="feature-card__media">
            <svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%' }}>
              <rect width="400" height="240" fill="var(--bg-sunken)" />
              {/* Left: Job Description requirement */}
              <rect x="25" y="24" width="155" height="62" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
              <text x="35" y="42" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="8">JOB DESCRIPTION CLAUSE</text>
              <text x="35" y="57" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9" fontWeight="bold">"High-load Kafka"</text>
              <text x="35" y="72" fill="var(--text-secondary)" fontFamily="var(--p-font-mono)" fontSize="8">Must handle 100k msg/s</text>
              
              {/* Right: CV Bullet Point */}
              <rect x="220" y="24" width="155" height="62" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
              <text x="230" y="42" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="8">CV EXPERIENCE BULLET</text>
              <text x="230" y="57" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9" fontWeight="bold">"Redpanda pipeline"</text>
              <text x="230" y="72" fill="var(--text-secondary)" fontFamily="var(--p-font-mono)" fontSize="8">Achieved 1.4ms p99 latency</text>
              
              {/* Trace connector */}
              <line x1="180" y1="55" x2="220" y2="55" stroke="var(--signal-accent)" strokeWidth="1.5" strokeDasharray="3 3" />
              <circle cx="200" cy="55" r="3.5" fill="var(--signal-accent)" />
              
              {/* Match Output Box: x=25 to 375 */}
              <rect x="25" y="104" width="350" height="96" fill="var(--bg-primary)" stroke="var(--signal-accent)" strokeWidth="1.5" />
              <text x="40" y="129" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="11" fontWeight="bold">SEMANTIC RELEVANCE: 92.4% MATCH</text>
              <text x="40" y="152" fill="var(--text-secondary)" fontFamily="var(--p-font-mono)" fontSize="9">Cosine similarity calculated via quantized 384-d vectors</text>
              <text x="40" y="172" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="8.5">Matched qualifications: "Redpanda", "throughput", "low latency"</text>
            </svg>
          </div>
          <div className="feature-card__body">
            <h3 className="feature-card__title">{t('f3Title')}</h3>
            <p className="feature-card__desc">
              {t('f3Desc')}
            </p>
          </div>
        </div>

        {/* Feature 04: Skill Gap Detector */}
        <div className="feature-card prism-rim prism-rim--inset">
          <div className="feature-card__header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <Search size={14} strokeWidth={1.8} />
              <span>{t('f4Label')}</span>
            </span>
            <span>04</span>
          </div>
          <div className="feature-card__media">
            <svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%' }}>
              <rect width="400" height="240" fill="var(--bg-sunken)" />
              {/* Matched row */}
              <rect x="30" y="24" width="340" height="34" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
              <text x="45" y="45" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9">› System Architecture &amp; C++</text>
              <text x="355" y="45" fill="var(--p-status-nominal)" fontFamily="var(--p-font-mono)" fontSize="9" fontWeight="bold" textAnchor="end">FOUND</text>
              
              {/* Gap row 1 */}
              <rect x="30" y="66" width="340" height="42" fill="var(--bg-primary)" stroke="var(--signal-accent)" strokeWidth="1.5" />
              <text x="45" y="86" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="9" fontWeight="bold">! Kubernetes Operators (C++)</text>
              <text x="355" y="86" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="9" fontWeight="bold" textAnchor="end">MISSING</text>
              <text x="45" y="99" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="8">Fix: Highlight container orchestration in Projects section</text>
              
              {/* Matched row 2 */}
              <rect x="30" y="116" width="340" height="34" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
              <text x="45" y="137" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9">› PostgreSQL &amp; pgvector indexing</text>
              <text x="355" y="137" fill="var(--p-status-nominal)" fontFamily="var(--p-font-mono)" fontSize="9" fontWeight="bold" textAnchor="end">FOUND</text>
              
              {/* Gap row 2 */}
              <rect x="30" y="158" width="340" height="42" fill="var(--bg-primary)" stroke="var(--signal-accent)" strokeWidth="1.5" />
              <text x="45" y="178" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="9" fontWeight="bold">! eBPF / Kernel Profiling</text>
              <text x="355" y="178" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="9" fontWeight="bold" textAnchor="end">MISSING</text>
              <text x="45" y="191" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="8">Fix: Add Linux performance tracing to experience</text>
            </svg>
          </div>
          <div className="feature-card__body">
            <h3 className="feature-card__title">{t('f4Title')}</h3>
            <p className="feature-card__desc">
              {t('f4Desc')}
            </p>
          </div>
        </div>

        <div className="feature-card prism-rim prism-rim--inset">
          <div className="feature-card__header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <ScanLine size={14} strokeWidth={1.8} />
              <span>{t('f5Label')}</span>
            </span>
            <span>05</span>
          </div>
          <div className="feature-card__media">
            <svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%' }}>
              <rect width="400" height="240" fill="var(--bg-sunken)" />
              {/* Coordinate Grid */}
              <line x1="35" y1="20" x2="35" y2="220" stroke="var(--border-secondary)" strokeWidth="0.8" />
              <line x1="20" y1="200" x2="380" y2="200" stroke="var(--border-secondary)" strokeWidth="0.8" />
              <text x="365" y="215" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="8">+X</text>
              <text x="22" y="30" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="8">+Y</text>
              
              {/* Bounding box 1 */}
              <rect x="48" y="30" width="304" height="28" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
              <text x="60" y="48" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9">LINE [01]: "PRODUCT &amp; OPERATIONS LEAD"</text>
              <text x="340" y="48" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="8" textAnchor="end">(x:54, y:720)</text>
              
              {/* Bounding box 2 */}
              <rect x="48" y="66" width="304" height="44" fill="var(--bg-primary)" stroke="var(--signal-accent)" strokeWidth="1.5" />
              <text x="60" y="85" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="9">READING ORDER: TOP TO BOTTOM</text>
              <text x="60" y="100" fill="var(--text-secondary)" fontFamily="var(--p-font-mono)" fontSize="8">Clean selectable text for easy review</text>
              
              {/* Bounding box 3 */}
              <rect x="48" y="118" width="304" height="28" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
              <text x="60" y="136" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="9">LINE [04]: "SKILLS · PROJECTS · RESULTS"</text>
              <text x="340" y="136" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="8" textAnchor="end">(x:54, y:640)</text>
              
              <text x="200" y="185" fill="var(--text-tertiary)" fontFamily="var(--p-font-mono)" fontSize="8.5" textAnchor="middle">SINGLE-COLUMN FLOW · NO OVERLAPPING TEXT</text>
            </svg>
          </div>
          <div className="feature-card__body">
            <h3 className="feature-card__title">{t('f5Title')}</h3>
            <p className="feature-card__desc">
              {t('f5Desc')}
            </p>
          </div>
        </div>

        {/* Feature 06: Instant Browser Export */}
        <div className="feature-card prism-rim prism-rim--inset">
          <div className="feature-card__header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <Zap size={14} strokeWidth={1.8} />
              <span>{t('f6Label')}</span>
            </span>
            <span>06</span>
          </div>
          <div className="feature-card__media">
            <svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%' }}>
              <rect width="400" height="240" fill="var(--bg-sunken)" />
              <text x="30" y="38" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="10" fontWeight="bold">LOCAL PDF EXPORT IN YOUR BROWSER</text>
              
              {/* Traditional server bar */}
              <text x="30" y="66" fill="var(--text-secondary)" fontFamily="var(--p-font-mono)" fontSize="8">Server queue &amp; upload wait</text>
              <rect x="30" y="74" width="340" height="20" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
              <rect x="30" y="74" width="240" height="20" fill="var(--text-tertiary)" />
              
              {/* Browser export bar */}
              <text x="30" y="114" fill="var(--text-primary)" fontFamily="var(--p-font-mono)" fontSize="8">EzCV client-side PDF export (private)</text>
              <rect x="30" y="122" width="340" height="20" fill="var(--bg-secondary)" stroke="var(--border-primary)" strokeWidth="1" />
              <rect x="30" y="122" width="36" height="20" fill="var(--signal-accent)" />
              <text x="74" y="136" fill="var(--signal-accent)" fontFamily="var(--p-font-mono)" fontSize="9.5" fontWeight="bold">FAST PREVIEW &amp; DOWNLOAD</text>
              
              {/* Export CTA button */}
              <rect x="30" y="165" width="340" height="38" fill="var(--interactive-bg)" stroke="var(--border-primary)" />
              <text x="200" y="189" fill="var(--interactive-text)" fontFamily="var(--p-font-mono)" fontSize="10" fontWeight="bold" textAnchor="middle">DOWNLOAD CLEAN PDF</text>
            </svg>
          </div>
          <div className="feature-card__body">
            <h3 className="feature-card__title">{t('f6Title')}</h3>
            <p className="feature-card__desc">
              {t('f6Desc')}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
