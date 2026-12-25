'use client';

import { useTranslations } from 'next-intl';

import { Card } from '@/components/card';
import { Chip } from '@/components/chip';
import { Shape } from '@/components/shape';
import { costsCredit, CreditCost, type AiChoice } from '@/features/ai-credits';

import styles from './chat-start.module.css';
import { useQuickPrompts } from './use-quick-prompts';

/** What the panel shows before the first question. */
export function ChatStart({ choice, onAsk }: { choice: AiChoice; onAsk: (prompt: string) => void }) {
  const t = useTranslations('workbench.ai');
  const prompts = useQuickPrompts();
  const cost = costsCredit(choice) ? 'chat-prompts-cost' : undefined;

  return (
    <div className={styles.start}>
      <Card status="info" className={styles.hero}>
        <Shape name="soft-burst" size={64} className={styles.shape} />
        <div className={styles.text}>
          <h3 className={styles.title}>{t('emptyTitle')}</h3>
          <p className={styles.subtitle}>{t('emptySubtitle')}</p>
        </div>
      </Card>
      <CreditCost choice={choice} id="chat-prompts-cost" className={styles.cost} />
      <div role="group" aria-label={t('promptsMenu')} className={styles.prompts}>
        {prompts.map(({ id, icon, label, prompt }) => (
          <Chip key={id} icon={icon} aria-describedby={cost} onPress={() => onAsk(prompt)}>
            {label}
          </Chip>
        ))}
      </div>
    </div>
  );
}
