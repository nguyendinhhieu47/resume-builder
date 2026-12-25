import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { FeatureBento } from './feature-bento';
import { HeroSection } from './hero-section';
import styles from './portfolio-page.module.css';

/** The home page: what EzCV does, and the way in. */
export function PortfolioPage() {
  const t = useTranslations('editorial.paid');

  return (
    <div className={styles.page}>
      <HeroSection />
      <FeatureBento />
      <p className={styles.paid}>
        {t.rich('text', {
          link: (chunks) => (
            <Link href="/pricing" className={styles.paidLink}>
              {chunks}
            </Link>
          ),
        })}
      </p>
    </div>
  );
}
