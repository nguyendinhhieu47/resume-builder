'use client';

import { useRef, useState } from 'react';
import { AlignLeft, Building2, FileText, Plus, RefreshCw, Trash2, User } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { IconButton } from '@/components/icon-button';
import { TextField, type TextFieldProps } from '@/components/text-field';
import type { CoverLetterContent } from '@/contracts/cover-letter.contract';

import type { LetterActions } from '../hooks/use-letter-actions';
import styles from './letter-form.module.css';
import { LetterSection } from './letter-section';

type Sender = CoverLetterContent['sender'];
type Recipient = CoverLetterContent['recipient'];

const SENDER_FIELDS: Array<{ key: keyof Sender; label: string } & Pick<TextFieldProps, 'type' | 'autoComplete'>> = [
  { key: 'fullName', label: 'senderName', autoComplete: 'name' },
  { key: 'title', label: 'senderTitle', autoComplete: 'organization-title' },
  { key: 'email', label: 'senderEmail', type: 'email', autoComplete: 'email' },
  { key: 'phone', label: 'senderPhone', type: 'tel', autoComplete: 'tel' },
  { key: 'location', label: 'senderLocation' },
  { key: 'website', label: 'senderWebsite', autoComplete: 'url' },
];
const RECIPIENT_FIELDS: Array<{ key: keyof Recipient; label: string }> = [
  { key: 'name', label: 'recipientName' },
  { key: 'company', label: 'recipientCompany' },
  { key: 'title', label: 'recipientTitle' },
  { key: 'address', label: 'recipientAddress' },
];

interface LetterFormProps {
  content: CoverLetterContent;
  /** Gets the newest content, so that fields filled in together (autofill) all arrive. */
  onChange: (update: (content: CoverLetterContent) => Partial<CoverLetterContent>) => void;
  actions: LetterActions;
  /** The CV the details would come from. */
  cvTitle: string | undefined;
}

const summary = (parts: string[], separator: string) =>
  parts.map((part) => part.trim()).filter(Boolean).join(separator);

export function LetterForm({ content, onChange, actions, cvTitle }: LetterFormProps) {
  const t = useTranslations('workspace.coverLetter');
  const { sender, recipient, paragraphs } = content;
  const addButton = useRef<HTMLButtonElement>(null);
  /** The paragraph that takes the focus when it appears. */
  const [addedIndex, setAddedIndex] = useState<number | null>(null);

  return (
    <div className={styles.form}>
      <Card status="letter" className={styles.sync}>
        <FileText className={styles.syncIcon} aria-hidden="true" />
        <div className={styles.syncText}>
          <h2 className={styles.syncTitle}>{t('syncTitle')}</h2>
          <p className={styles.syncSource} title={cvTitle}>
            {cvTitle ?? t('syncNoCv')}
          </p>
        </div>
        <Button size="s" className={styles.syncButton} icon={<RefreshCw />} onPress={actions.syncFromCv}>
          {t('syncAction')}
        </Button>
      </Card>

      <LetterSection icon={<User />} title={t('senderSection')} summary={summary([sender.fullName, sender.title], ' · ')}>
        <div className={styles.grid}>
          {SENDER_FIELDS.map(({ key, label, ...field }) => (
            <TextField
              key={key}
              {...field}
              label={t(label)}
              value={sender[key]}
              onChange={(value) => onChange((now) => ({ sender: { ...now.sender, [key]: value } }))}
            />
          ))}
        </div>
      </LetterSection>

      <LetterSection
        icon={<Building2 />}
        title={t('recipientSection')}
        summary={summary([recipient.name, recipient.company], ', ')}
      >
        <div className={styles.grid}>
          {RECIPIENT_FIELDS.map(({ key, label }) => (
            <TextField
              key={key}
              label={t(label)}
              value={recipient[key]}
              onChange={(value) => onChange((now) => ({ recipient: { ...now.recipient, [key]: value } }))}
            />
          ))}
          <TextField label={t('date')} value={content.date} onChange={(date) => onChange(() => ({ date }))} />
        </div>
        <TextField label={t('subject')} value={content.subject} onChange={(subject) => onChange(() => ({ subject }))} />
      </LetterSection>

      <LetterSection
        icon={<AlignLeft />}
        title={t('bodySection')}
        summary={t('paragraphCount', { count: paragraphs.length })}
        isInitiallyOpen
      >
        <TextField label={t('greeting')} value={content.greeting} onChange={(greeting) => onChange(() => ({ greeting }))} />
        {paragraphs.map((paragraph, index) => (
          <TextField
            key={index}
            multiline
            rows={2}
            hideLabel
            autoFocus={index === addedIndex}
            className={styles.paragraph}
            label={t('paragraphLabel', { index: index + 1 })}
            value={paragraph}
            onChange={(text) =>
              onChange((now) => ({ paragraphs: now.paragraphs.map((old, i) => (i === index ? text : old)) }))
            }
            trailing={
              paragraphs.length > 1 ? (
                <IconButton
                  aria-label={t('removeParagraph', { index: index + 1 })}
                  onPress={() => {
                    setAddedIndex(null);
                    actions.deleteParagraph(index);
                    // The button that had the focus may be gone.
                    addButton.current?.focus({ preventScroll: true });
                  }}
                >
                  <Trash2 />
                </IconButton>
              ) : undefined
            }
          />
        ))}
        <Button
          ref={addButton}
          variant="text"
          className={styles.add}
          icon={<Plus />}
          onPress={() => {
            setAddedIndex(paragraphs.length);
            actions.addParagraph();
          }}
        >
          {t('addParagraph')}
        </Button>
        <TextField label={t('signOff')} value={content.signOff} onChange={(signOff) => onChange(() => ({ signOff }))} />
      </LetterSection>
    </div>
  );
}
