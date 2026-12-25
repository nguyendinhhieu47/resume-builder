import { useTranslations } from 'next-intl';
import { Check, FileText, SearchX, TextCursorInput } from 'lucide-react';

import { Card } from '@/components/card';

import { MIN_JD_CHARS, type JdMatch as Match } from '../../lib/jd-keywords';
import { KeywordChips } from './keyword-chips';
import { NoteCard } from './note-card';
import { LEVEL_ICON, scoreLevel } from './score-level';
import styles from './jd-match.module.css';

const LEVEL = {
  success: 'jdLevelSuccess',
  warning: 'jdLevelWarning',
  attention: 'jdLevelAttention',
} as const;

const NOTES = {
  empty: { title: 'jdEmpty', hint: 'jdEmptyHint', Icon: FileText },
  short: { title: 'jdShort', hint: 'jdShortHint', Icon: TextCursorInput },
  noKeywords: { title: 'jdNoKeywords', hint: 'jdNoKeywordsHint', Icon: SearchX },
} as const;

interface JdMatchProps {
  match: Match;
  /** The skill group a pressed keyword goes to. */
  groupName: string;
  onAddKeyword: (keyword: string) => void;
}

/** Which keywords of the job description the CV has, or why there is nothing to compare. */
export function JdMatch({ match, groupName, onAddKeyword }: JdMatchProps) {
  const t = useTranslations('workbench.check');

  if (match.state !== 'matched') {
    const { title, hint, Icon } = NOTES[match.state];
    return (
      <NoteCard icon={<Icon />} title={t(title)}>
        <p>{t(hint, { min: MIN_JD_CHARS })}</p>
      </NoteCard>
    );
  }

  const { matched, missing, total, rate, isCapped } = match;
  const level = scoreLevel(rate);
  const Icon = LEVEL_ICON[level];
  return (
    <>
      <Card status={level} className={styles.summary}>
        <h3 className={styles.level}>
          <Icon aria-hidden="true" />
          <span>{t(LEVEL[level])}</span>
        </h3>
        <p role="status">{t('jdCount', { matched: matched.length, total })}</p>
        <span className={styles.track} aria-hidden="true">
          <span className={styles.fill} style={{ width: `${rate}%` }} />
        </span>
        {isCapped ? <p>{t('jdCapped', { count: total })}</p> : null}
      </Card>
      <Card className={styles.group}>
        <h3 className={styles.title}>
          {t('keywordsMissing')} ({missing.length})
        </h3>
        <p>{missing.length > 0 ? t('missingKeywordsHint', { group: groupName }) : t('noneMissing')}</p>
        {missing.length > 0 ? <KeywordChips keywords={missing} onAdd={onAddKeyword} /> : null}
      </Card>
      <Card className={styles.group}>
        <h3 className={styles.title}>
          {t('keywordsMatched')} ({matched.length})
        </h3>
        {matched.length > 0 ? (
          <ul className={styles.matched}>
            {matched.map((keyword) => (
              <li key={keyword} data-status="success">
                <Check aria-hidden="true" />
                <span>{keyword}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t('noneMatched')}</p>
        )}
      </Card>
    </>
  );
}
