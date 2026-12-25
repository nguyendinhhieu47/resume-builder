'use client';

import { useTranslations } from 'next-intl';

import type { Mention } from '../../lib/chat-text';
import styles from './mention-menu.module.css';

const SECTION_OF: Partial<Record<Mention, string>> = { cover_letter: 'coverLetter' };

export const mentionOptionId = (listId: string, handle: Mention) => `${listId}-${handle}`;

export interface MentionMenuProps {
  id: string;
  options: Mention[];
  active: Mention;
  onActivate: (handle: Mention) => void;
  onPick: (handle: Mention) => void;
}

/** The parts of a CV to point the AI at. The text field keeps the focus and drives it by keyboard. */
export function MentionMenu({ id, options, active, onActivate, onPick }: MentionMenuProps) {
  const t = useTranslations('workbench.ai');
  return (
    <ul id={id} role="listbox" aria-label={t('mentionAria')} className={styles.menu}>
      {options.map((handle) => (
        <li
          key={handle}
          id={mentionOptionId(id, handle)}
          role="option"
          aria-selected={handle === active}
          ref={handle === active ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
          className={styles.option}
          onMouseDown={(event) => event.preventDefault()}
          onMouseMove={() => handle !== active && onActivate(handle)}
          onClick={() => onPick(handle)}
        >
          <span>{t(`sections.${SECTION_OF[handle] ?? handle}` as never)}</span>
          <span className={styles.handle}>@{handle}</span>
        </li>
      ))}
    </ul>
  );
}
