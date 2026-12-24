import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Shape } from '@/components/shape';
// Not through the feature's index: that would send the whole editor to the home page.
import { getTemplateById } from '@/features/cv-workbench/lib/templates';
import { cx } from '@/lib/cx';

import { SHOWCASE } from '../lib/showcase';
import styles from './template-sheets.module.css';

/** Three real templates; names and pictures come from the catalog, as in the gallery they lead to. */
export function TemplateSheets() {
  const t = useTranslations('editorial.hero');

  return (
    <ul className={styles.sheets}>
      {SHOWCASE.map(({ id, spot, shape }, index) => {
        const { name, imageUrl } = getTemplateById(id);
        return (
          <li key={id} className={cx(styles.spot, styles[spot])}>
            <Shape name={shape} className={styles.shape} style={{ width: '100%', height: '100%' }} />
            <Link href="/templates" className={styles.sheet}>
              <Image
                src={imageUrl}
                alt={t('sheetAlt', { name })}
                width={640}
                height={906}
                loading={index === 0 ? 'eager' : 'lazy'}
                fetchPriority={index === 0 ? 'high' : undefined}
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
