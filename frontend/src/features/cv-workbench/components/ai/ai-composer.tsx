'use client';

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowUp, AtSign, Lightbulb, Paperclip, Square } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { IconButton } from '@/components/icon-button';
import { MenuButton } from '@/components/menu';
import { snackbars } from '@/components/snackbar';
import { Tooltip } from '@/components/tooltip';
import type { AiChatAttachment, AiFocusContext } from '@/contracts/ai.contract';
import { AiNotices, costsCredit, CreditBadge, CreditCost } from '@/features/ai-credits';
import { ProviderPicker } from '@/features/ai-provider-picker';

import type { AiAssistant } from '../../hooks/use-ai-assistant';
import { fitText, mentionAt, mentionsFor, type Mention } from '../../lib/chat-text';
import styles from './ai-composer.module.css';
import { AttachmentChips } from './attachment-chips';
import { MentionMenu, mentionOptionId } from './mention-menu';
import { useQuickPrompts } from './use-quick-prompts';
import hidden from './visually-hidden.module.css';

const MAX_LENGTH = 2000;
const MAX_FILE_CHARS = 18000;
const MAX_HEIGHT = 144;

export interface AiComposerProps {
  assistant: AiAssistant;
  focusContext: AiFocusContext | null;
  onClearFocusContext: () => void;
}

export function AiComposer({ assistant, focusContext, onClearFocusContext }: AiComposerProps) {
  const t = useTranslations('workbench.ai');
  const tCommon = useTranslations('common.workspace');
  const tCredits = useTranslations('credits');
  const uid = useId();
  const listId = `${uid}-mentions`;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const prompts = useQuickPrompts();

  const { chat, choice, setDraft } = assistant;
  const { draft: text, attachments, lostFiles, isRunning } = chat;
  const cost = costsCredit(choice) ? tCredits('usesOne') : null;
  const costId = chat.messages.length > 0 ? `${uid}-cost` : 'chat-prompts-cost';
  const [caret, setCaret] = useState(0);
  const [isFocused, setFocused] = useState(false);
  const [isDismissed, setDismissed] = useState(false);
  const [activeHandle, setActiveHandle] = useState<Mention | null>(null);
  const [isCut, setCut] = useState(false);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = '0px';
    input.style.height = `${Math.min(input.scrollHeight, MAX_HEIGHT)}px`;
  }, [text]);

  const mention = mentionAt(text, caret);
  const options = mention && isFocused && !isDismissed ? mentionsFor(mention.query) : [];
  const active = activeHandle && options.includes(activeHandle) ? activeHandle : options[0];

  const change = (value: string, at: number) => {
    // A question that came back can be longer already, with what was typed since.
    const fitted = fitText(value, Math.max(MAX_LENGTH, text.length), at);
    setDraft(fitted.text);
    setCut(fitted.isCut);
    setDismissed(false);
    const position = Math.max(0, at - (value.length - fitted.text.length));
    setCaret(position);
    return position;
  };

  const insert = (words: string, from = caret) => {
    const position = change(text.slice(0, from) + words + text.slice(caret), from + words.length);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(position, position);
    });
  };

  const pick = (handle: Mention) => {
    if (mention) insert(`@${handle} `, mention.start);
    setActiveHandle(null);
  };

  const send = () => {
    if (isRunning) return;
    inputRef.current?.focus();
    if (!text.trim() && attachments.length === 0) return;
    assistant.sendDraft();
    setCaret(0);
    setCut(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter and the arrows belong to the input method while it is composing.
    if (event.nativeEvent.isComposing) return;
    if (active) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setActiveHandle(options[(options.indexOf(active) + step + options.length) % options.length]);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        pick(active);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setDismissed(true);
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  };

  const addFiles = async (files: File[]) => {
    const added: AiChatAttachment[] = [];
    for (const file of files) {
      try {
        // At most four bytes a character.
        const content = (await file.slice(0, MAX_FILE_CHARS * 4).text()).slice(0, MAX_FILE_CHARS);
        added.push({ id: crypto.randomUUID(), name: file.name, size: file.size, content });
      } catch {
        snackbars.add({ text: t('fileUnreadable', { name: file.name }), closeLabel: tCommon('close') });
      }
    }
    assistant.addAttachments(added);
    inputRef.current?.focus();
  };

  return (
    <div className={styles.composer}>
      <AiNotices choice={choice} failure={chat.refusal} isRunning={isRunning} />
      <div className={styles.box}>
        {active ? (
          <MentionMenu id={listId} options={options} active={active} onActivate={setActiveHandle} onPick={pick} />
        ) : null}
        <AttachmentChips
          focusContext={focusContext}
          onClearFocusContext={() => {
            onClearFocusContext();
            inputRef.current?.focus();
          }}
          attachments={attachments}
          onRemove={(id) => {
            assistant.removeAttachment(id);
            inputRef.current?.focus();
          }}
          provider={choice.settings.provider}
          lostFiles={lostFiles}
          onCloseLost={() => {
            assistant.forgetLostFiles();
            inputRef.current?.focus();
          }}
        />

        <label htmlFor={`${uid}-input`} className={hidden.hidden}>
          {t('composerLabel')}
        </label>
        <textarea
          ref={inputRef}
          id={`${uid}-input`}
          rows={1}
          value={text}
          placeholder={t('composerPlaceholder')}
          aria-autocomplete="list"
          aria-controls={active ? listId : undefined}
          aria-activedescendant={active ? mentionOptionId(listId, active) : undefined}
          aria-describedby={`${uid}-hint`}
          onChange={(event) => change(event.target.value, event.target.selectionStart)}
          onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className={styles.input}
        />

        <div className={styles.toolbar}>
          <Tooltip content={t('attachFile')}>
            <IconButton aria-label={t('attachFile')} onPress={() => fileRef.current?.click()}>
              <Paperclip />
            </IconButton>
          </Tooltip>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,.json,.csv"
            multiple
            hidden
            onChange={(event) => {
              void addFiles(Array.from(event.target.files ?? []));
              event.target.value = '';
            }}
          />
          <Tooltip content={t('mentionSection')}>
            <IconButton
              aria-label={t('mentionSection')}
              onPress={() => insert(caret > 0 && !/\s/.test(text[caret - 1] ?? ' ') ? ' @' : '@')}
            >
              <AtSign />
            </IconButton>
          </Tooltip>
          {chat.messages.length > 0 ? (
            <MenuButton
              aria-label={cost ? `${t('promptsMenu')}. ${cost}` : t('promptsMenu')}
              header={cost ? <p className={styles.cost}>{cost}</p> : undefined}
              placement="top start"
              trigger={
                <IconButton aria-label={t('promptsMenu')} isDisabled={isRunning}>
                  <Lightbulb />
                </IconButton>
              }
              items={prompts.map(({ id, label, icon, prompt }) => ({
                id,
                label,
                icon,
                onAction: () => void assistant.sendMessage(prompt),
              }))}
            />
          ) : null}
          <ProviderPicker choice={choice} />
          {/* One button for both, so that it keeps the focus. */}
          <IconButton
            variant="filled"
            aria-label={t(isRunning ? 'stopBtn' : 'sendBtn')}
            aria-describedby={cost && !isRunning ? costId : undefined}
            className={styles.send}
            onPress={isRunning ? assistant.stopGenerating : send}
          >
            {isRunning ? <Square fill="currentColor" /> : <ArrowUp />}
          </IconButton>
        </div>
      </div>

      <div className={styles.below}>
        {choice.settings.provider === 'ezcv' ? <CreditBadge overview={choice.credits.overview} /> : null}
        {/* An empty chat says it beside its prompts. */}
        {chat.messages.length > 0 ? <CreditCost choice={choice} id={costId} className={styles.price} /> : null}
        <p id={`${uid}-hint`} className={styles.hint}>
          {t('hintKeys')}
        </p>
        <p role="status" className={styles.count}>
          {isCut ? t('textCut', { max: MAX_LENGTH }) : null}
        </p>
        {text.length > MAX_LENGTH * 0.9 && !isCut ? (
          <p className={styles.count}>{t('charCount', { count: text.length, max: MAX_LENGTH })}</p>
        ) : null}
      </div>
    </div>
  );
}
