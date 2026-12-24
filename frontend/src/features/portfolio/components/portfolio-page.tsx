import { FeatureBento } from './feature-bento';
import { HeroSection } from './hero-section';
import styles from './portfolio-page.module.css';

/** The home page: what EzCV does, and the way in. */
export function PortfolioPage() {
  return (
    <div className={styles.page}>
      <HeroSection />
      <FeatureBento />
    </div>
  );
}
