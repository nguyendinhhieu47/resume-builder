import { useTranslations } from 'next-intl';
import { CircleCheck, Sparkles } from 'lucide-react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { costsCredit, CreditCost, type AiChoice } from '@/features/ai-credits';
import { cx } from '@/lib/cx';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import type { AiReviewItem } from '../../lib/ai-review';
import { excerpt, type CheckIssue } from '../../lib/check-issues';
import { IssueCard } from './issue-card';
import { KeywordChips } from './keyword-chips';
import { openInEditor } from './open-in-editor';
import styles from './issue-list.module.css';

const SHOWN_BULLETS = 3;
/** Enough for the AI to know which ones; it gets the whole CV anyway. */
const PROMPT_BULLETS = 8;
const SHOWN_KEYWORDS = 5;
const SHOWN_PHRASES = 5;

/** The part of the CV an issue is about, as the AI's focus names it. */
const SECTION = {
  lowActionVerbs: 'experience',
  lowMetrics: 'experience',
  lowSkills: 'skills',
  missingJdKeywords: 'skills',
  missingSummary: 'personalInfo',
} as const;

type AiFixable = Extract<CheckIssue, { code: keyof typeof SECTION | 'wordingIssues' }>;
type Wording = Extract<CheckIssue, { code: 'wordingIssues' }>;

const sectionOf = (issue: AiFixable) => (issue.code === 'wordingIssues' ? issue.section : SECTION[issue.code]);
const phrasesOf = ({ items }: Wording) => [...new Set(items.map(({ phrase }) => phrase))];
/** Each phrase with its field, so that the AI changes only those. */
const placesOf = ({ items }: Wording) => items.map(({ path, phrase }) => `${path}: "${phrase}"`);

/** Fields of the header, which only the person can fill in. */
const CONTACT = new Set<string>(['missingName', 'missingEmail', 'missingPhone', 'missingLocation']);

/** What only the person can fill in is not for the AI: it would have to make it up. */
const isAiFixable = (issue: CheckIssue): issue is AiFixable =>
  issue.code === 'wordingIssues' || issue.code in SECTION;

interface IssueListProps {
  builder: UseCvBuilderReturn;
  issues: CheckIssue[];
  aiIssues: AiReviewItem[];
  /** The AI that a press on "Fix with AI" asks. */
  choice: AiChoice;
  /** The skill group a pressed keyword goes to. */
  groupName: string;
  onAddKeyword: (keyword: string) => void;
  onSeeKeywords: () => void;
}

export function IssueList({ builder, issues, aiIssues, choice, groupName, onAddKeyword, onSeeKeywords }: IssueListProps) {
  const t = useTranslations('workbench.check');
  /** Hands a question to the AI panel, which sends it. */
  const ask = (focus: Parameters<typeof builder.askAiWithContext>[0], prompt: string) => {
    // `askAiWithContext` keeps the last focus when it gets none, and "fix all" is about the whole CV.
    builder.setAiFocusContext(focus);
    builder.askAiWithContext(focus, prompt, { autoSend: true });
  };

  const titleOf = (issue: CheckIssue) => {
    if (issue.code === 'missingJdKeywords') return t('missingKeywords', { count: issue.keywords.length });
    if ('bullets' in issue) return t(issue.code, { count: issue.bullets.length });
    if (issue.code === 'moreSkills') return t(issue.code, { count: issue.count });
    if (issue.code === 'wordingIssues') return t(issue.code, { count: issue.items.length });
    return t(issue.code);
  };
  const hintOf = (issue: CheckIssue) => {
    if (issue.code === 'missingJdKeywords') return t('missingKeywordsHint', { group: groupName });
    if (issue.code === 'moreSkills') return t('moreSkillsHint', { points: issue.points });
    if ('bullets' in issue) {
      return issue.points === undefined
        ? t(`${issue.code}Hint`, { ratio: issue.ratio })
        : t(`${issue.code}Points`, { ratio: issue.ratio, points: issue.points });
    }
    return t(`${issue.code}Hint`);
  };

  /** The issue's own details, for the AI. */
  const detailsOf = (issue: AiFixable): string[] => {
    if (issue.code === 'missingJdKeywords') return [issue.keywords.join(', ')];
    if (issue.code === 'wordingIssues') return placesOf(issue).map((place) => `- ${place}`);
    return 'bullets' in issue ? issue.bullets.slice(0, PROMPT_BULLETS).map((bullet) => `- ${excerpt(bullet)}`) : [];
  };
  const fix = (issue: AiFixable) => {
    const title = titleOf(issue);
    ask(
      { section: sectionOf(issue), label: title, text: hintOf(issue) },
      [`${t('fixPrompt')} ${title}`, ...detailsOf(issue), t('fixRule')].join('\n'),
    );
  };
  const fixAiIssue = (issue: AiReviewItem) =>
    ask(
      issue.section ? { section: issue.section, label: issue.title, text: issue.message } : null,
      issue.fixPrompt || issue.message || issue.title,
    );

  const fixable = issues.filter(isAiFixable);
  const fixableCount = fixable.length + aiIssues.length;
  const fixAll = () => {
    const lines = [
      ...fixable.map((issue) => {
        if (issue.code === 'missingJdKeywords') return `${titleOf(issue)}: ${issue.keywords.join(', ')}`;
        if (issue.code === 'wordingIssues') return `${titleOf(issue)}: ${placesOf(issue).join('; ')}`;
        return titleOf(issue);
      }),
      ...aiIssues.map((issue) => `${issue.title}: ${excerpt(issue.message, 160)}`),
    ];
    ask(
      null,
      [t('fixAllPrompt'), ...lines.map((line) => `- ${line}`), t('fixRule')].join('\n'),
    );
  };

  if (issues.length + aiIssues.length === 0) {
    return (
      <Card status="success" className={styles.issue}>
        <CircleCheck className={styles.icon} aria-hidden="true" />
        <div className={styles.body}>
          <h3 className={styles.title}>{t('allGood')}</h3>
          <p>{t('allGoodHint')}</p>
        </div>
      </Card>
    );
  }

  // Each press sends at once.
  const cost = costsCredit(choice) ? 'check-fix-cost' : undefined;
  const fixButton = (onPress: () => void, about: string) => (
    <Button
      size="s"
      icon={<Sparkles />}
      aria-label={`${t('fixWithAi')}: ${about}`}
      aria-describedby={cost}
      onPress={onPress}
    >
      {t('fixWithAi')}
    </Button>
  );

  return (
    <>
      {fixableCount > 0 ? (
        <CreditCost choice={choice} id="check-fix-cost" className={styles.cost}>
          {t('fixCost')}
        </CreditCost>
      ) : null}
      <ul className={styles.list}>
        {issues.map((issue) => (
          <li key={issue.code}>
            <IssueCard
              level={issue.code === 'missingName' || issue.code === 'missingEmail' ? 'attention' : 'warning'}
              title={titleOf(issue)}
              hint={hintOf(issue)}
            >
              {'bullets' in issue ? (
                <ul className={styles.quotes}>
                  {issue.bullets.slice(0, SHOWN_BULLETS).map((bullet, index) => (
                    <li key={index}>{t('quote', { text: excerpt(bullet) })}</li>
                  ))}
                  {issue.bullets.length > SHOWN_BULLETS ? (
                    <li>{t('moreBullets', { count: issue.bullets.length - SHOWN_BULLETS })}</li>
                  ) : null}
                </ul>
              ) : null}
              {issue.code === 'wordingIssues' ? (
                <ul className={styles.quotes}>
                  {phrasesOf(issue)
                    .slice(0, SHOWN_PHRASES)
                    .map((phrase) => (
                      <li key={phrase}>{t('quote', { text: phrase })}</li>
                    ))}
                </ul>
              ) : null}
              {issue.code === 'missingJdKeywords' ? (
                <KeywordChips keywords={issue.keywords.slice(0, SHOWN_KEYWORDS)} onAdd={onAddKeyword} />
              ) : null}
              <div className={styles.actions}>
                {isAiFixable(issue) ? fixButton(() => fix(issue), titleOf(issue)) : null}
                {issue.code === 'missingJdKeywords' && issue.keywords.length > SHOWN_KEYWORDS ? (
                  <Button size="s" variant="text" className={styles.onStatus} onPress={onSeeKeywords}>
                    {t('seeAllKeywords', { count: issue.keywords.length })}
                  </Button>
                ) : null}
                {CONTACT.has(issue.code) ? (
                  <Button
                    size="s"
                    aria-label={`${t('fillIn')}: ${titleOf(issue)}`}
                    onPress={() => openInEditor(builder, { kind: 'header' })}
                  >
                    {t('fillIn')}
                  </Button>
                ) : null}
                {issue.code === 'moreSkills' ? (
                  <Button
                    size="s"
                    aria-label={`${t('fillIn')}: ${titleOf(issue)}`}
                    onPress={() => openInEditor(builder, { kind: 'section', sectionId: 'skills' })}
                  >
                    {t('fillIn')}
                  </Button>
                ) : null}
                {issue.code === 'noBullets' ? (
                  <Button
                    size="s"
                    onPress={() => openInEditor(builder, { kind: 'section', sectionId: 'experience' })}
                  >
                    {t('openExperience')}
                  </Button>
                ) : null}
              </div>
            </IssueCard>
          </li>
        ))}
        {aiIssues.map((issue, index) => (
          // The AI makes the ids up, so two can be the same.
          <li key={`ai-${index}`}>
            <IssueCard
              level={issue.severity === 'critical' ? 'attention' : 'warning'}
              title={issue.title}
              hint={issue.message}
              source={t(issue.severity === 'critical' ? 'aiCritical' : 'aiSuggests')}
            >
              <div className={styles.actions}>{fixButton(() => fixAiIssue(issue), issue.title)}</div>
            </IssueCard>
          </li>
        ))}
      </ul>
      {fixableCount > 1 ? (
        <div className={styles.fixAll}>
          <Button variant="tonal" icon={<Sparkles />} aria-describedby={cx('check-fix-all', cost)} onPress={fixAll}>
            {t('fixAll', { count: fixableCount })}
          </Button>
          <p id="check-fix-all">{t('fixAllHint')}</p>
        </div>
      ) : null}
    </>
  );
}
