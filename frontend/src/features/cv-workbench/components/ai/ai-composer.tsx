'use client';

import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  ArrowUp,
  AtSign,
  Check,
  ChevronDown,
  FileText,
  Paperclip,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type {
  AiChatAttachment,
  AiFocusContext,
  AiProvider,
} from '@/contracts/ai.contract';
import type { AiSettingsState } from '../../hooks/use-ai-assistant';
import styles from './ai-composer.module.css';

interface MentionOption {
  handle: string;
  labelKey:
    | 'mentionSummary'
    | 'mentionExperience'
    | 'mentionProjects'
    | 'mentionSkills'
    | 'mentionEducation'
    | 'mentionDesign'
    | 'mentionJd'
    | 'mentionCoverLetter'
    | 'mentionTracker';
}

const SECTION_MENTIONS: MentionOption[] = [
  { handle: 'summary', labelKey: 'mentionSummary' },
  { handle: 'experience', labelKey: 'mentionExperience' },
  { handle: 'projects', labelKey: 'mentionProjects' },
  { handle: 'skills', labelKey: 'mentionSkills' },
  { handle: 'education', labelKey: 'mentionEducation' },
  { handle: 'design', labelKey: 'mentionDesign' },
  { handle: 'jd', labelKey: 'mentionJd' },
  { handle: 'cover_letter', labelKey: 'mentionCoverLetter' },
  { handle: 'tracker', labelKey: 'mentionTracker' },
];

const PROVIDER_META: {
  id: AiProvider;
  level: 1 | 2 | 3;
  labelKey: 'providerBuiltin' | 'providerOpenai' | 'providerGemini' | 'providerOllama';
  descKey: 'providerBuiltinDesc' | 'providerOpenaiDesc' | 'providerGeminiDesc' | 'providerOllamaDesc';
}[] = [
  { id: 'builtin', level: 1, labelKey: 'providerBuiltin', descKey: 'providerBuiltinDesc' },
  { id: 'ollama', level: 2, labelKey: 'providerOllama', descKey: 'providerOllamaDesc' },
  { id: 'openai', level: 3, labelKey: 'providerOpenai', descKey: 'providerOpenaiDesc' },
  { id: 'gemini', level: 3, labelKey: 'providerGemini', descKey: 'providerGeminiDesc' },
];

const MAX_LENGTH = 2000;
const MAX_ATTACHMENT_CHARS = 18000;

function LevelBars({ level }: { level: 1 | 2 | 3 }) {
  return (
    <span aria-hidden className={styles.levelBars}>
      <span
        className={`${styles.levelBar} ${styles.levelBar1} ${level >= 1 ? styles.levelBarActive : ''}`}
      />
      <span
        className={`${styles.levelBar} ${styles.levelBar2} ${level >= 2 ? styles.levelBarActive : ''}`}
      />
      <span
        className={`${styles.levelBar} ${styles.levelBar3} ${level >= 3 ? styles.levelBarActive : ''}`}
      />
    </span>
  );
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface AiComposerProps {
  text: string;
  onTextChange: (next: string) => void;
  sending: boolean;
  settings: AiSettingsState;
  onUpdateSettings: (patch: Partial<AiSettingsState>) => void;
  focusContext: AiFocusContext | null;
  onClearFocusContext: () => void;
  onSend: (text: string, attachments: AiChatAttachment[]) => void;
  onStop: () => void;
}

export function AiComposer({
  text,
  onTextChange,
  sending,
  settings,
  onUpdateSettings,
  focusContext,
  onClearFocusContext,
  onSend,
  onStop,
}: AiComposerProps) {
  const t = useTranslations('workbench.ai');
  const uid = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const modelPopRef = useRef<HTMLDivElement>(null);

  const [attachments, setAttachments] = useState<AiChatAttachment[]>([]);
  const [caret, setCaret] = useState(0);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [mentionDismissed, setMentionDismissed] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);

  useEffect(() => {
    if (!modelOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!modelPopRef.current?.contains(e.target as Node)) {
        setModelOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModelOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [modelOpen]);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  const beforeCaret = text.slice(0, caret);
  const mentionMatch = /(^|\s)@(\w*)$/.exec(beforeCaret);
  const mentionQuery = mentionMatch ? mentionMatch[2].toLowerCase() : null;
  const mentionOptions =
    mentionQuery !== null
      ? SECTION_MENTIONS.filter((opt) => opt.handle.startsWith(mentionQuery))
      : [];
  const mentionOpen =
    mentionQuery !== null && !mentionDismissed && mentionOptions.length > 0;
  const activeMention = Math.min(mentionIndex, Math.max(0, mentionOptions.length - 1));

  const insertAt = (insert: string, replaceFrom = caret) => {
    const next = (text.slice(0, replaceFrom) + insert + text.slice(caret)).slice(
      0,
      MAX_LENGTH
    );
    const pos = Math.min(replaceFrom + insert.length, next.length);
    onTextChange(next);
    setCaret(pos);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  };

  const pickMention = (opt: MentionOption) => {
    const start = caret - (mentionQuery?.length ?? 0) - 1;
    insertAt(`@${opt.handle} `, start);
    setMentionIndex(0);
  };

  const handleSend = () => {
    const trimmed = text.trim();
    if ((!trimmed && attachments.length === 0) || sending) return;
    const sentAttachments = attachments;
    onSend(trimmed, sentAttachments);
    onTextChange('');
    setCaret(0);
    setAttachments([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        setMentionIndex(
          (activeMention + delta + mentionOptions.length) % mentionOptions.length
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        pickMention(mentionOptions[activeMention]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionDismissed(true);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const nextItems: AiChatAttachment[] = [];
    for (const file of Array.from(files)) {
      let content = '';
      try {
        const raw = await file.text();
        content = raw.slice(0, MAX_ATTACHMENT_CHARS);
      } catch {
        content = '';
      }
      nextItems.push({
        id: `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        size: file.size,
        content,
      });
    }
    setAttachments((prev) => [...prev, ...nextItems]);
    textareaRef.current?.focus();
  };

  const activeProviderMeta =
    PROVIDER_META.find((p) => p.id === settings.provider) ?? PROVIDER_META[0];
  const canSend = (text.trim().length > 0 || attachments.length > 0) && !sending;
  const nearLimit = text.length > MAX_LENGTH * 0.9;

  return (
    <div className={styles.composerWrap}>
      <div className={styles.composerBox}>
        {mentionOpen ? (
          <ul
            id={`${uid}-mentions`}
            role="listbox"
            aria-label={t('mentionAria')}
            className={`${styles.popover} ${styles.mentionPopover}`}
          >
            {mentionOptions.map((opt, idx) => (
              <li key={opt.handle} role="option" aria-selected={idx === activeMention}>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setMentionIndex(idx)}
                  onClick={() => pickMention(opt)}
                  className={`${styles.mentionItemBtn} ${idx === activeMention ? styles.mentionItemActive : ''}`}
                >
                  <span className={styles.mentionHandle}>@{opt.handle}</span>
                  <span className={styles.mentionDesc}>{t(opt.labelKey)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {focusContext || attachments.length > 0 ? (
          <div className={styles.chipsRow}>
            {focusContext ? (
              <span className={styles.focusChip}>
                <span className={styles.focusIconBadge}>
                  <Sparkles size={11} />
                </span>
                <span className={styles.chipLabel}>
                  {focusContext.label || focusContext.section}
                </span>
                <button
                  type="button"
                  className={styles.chipRemoveBtn}
                  onClick={onClearFocusContext}
                  aria-label={t('removeFocus')}
                >
                  <X size={11} />
                </button>
              </span>
            ) : null}
            {attachments.map((att) => (
              <span key={att.id} className={styles.attachChip}>
                <span className={styles.attachIconBadge}>
                  <FileText size={11} />
                </span>
                <span className={styles.chipLabel}>{att.name}</span>
                <span className={styles.chipSize}>{formatFileSize(att.size)}</span>
                <button
                  type="button"
                  className={styles.chipRemoveBtn}
                  onClick={() =>
                    setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                  }
                  aria-label={t('removeAttachment', { name: att.name })}
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        <label htmlFor={`${uid}-input`} className={styles.srOnly}>
          {t('composerLabel')}
        </label>
        <textarea
          ref={textareaRef}
          id={`${uid}-input`}
          rows={1}
          value={text}
          maxLength={MAX_LENGTH}
          placeholder={t('composerPlaceholder')}
          aria-autocomplete="list"
          aria-controls={mentionOpen ? `${uid}-mentions` : undefined}
          onChange={(e) => {
            onTextChange(e.target.value);
            setCaret(e.target.selectionStart);
            setMentionDismissed(false);
          }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          onKeyDown={handleKeyDown}
          className={styles.textarea}
        />

        <div className={styles.toolbar}>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => fileRef.current?.click()}
            aria-label={t('attachFile')}
            title={t('attachFile')}
          >
            <Paperclip size={15} />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,.json,.csv"
            multiple
            className={styles.srOnly}
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              void handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => {
              const needsSpace = caret > 0 && !/\s/.test(text[caret - 1] ?? '');
              insertAt(needsSpace ? ' @' : '@');
              setMentionDismissed(false);
            }}
            aria-label={t('mentionSection')}
            title={t('mentionSection')}
          >
            <AtSign size={15} />
          </button>

          <div ref={modelPopRef} className={styles.modelWrap}>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={modelOpen}
              onClick={() => setModelOpen((o) => !o)}
              className={styles.modelBtn}
            >
              <LevelBars level={activeProviderMeta.level} />
              <span>{t(activeProviderMeta.labelKey)}</span>
              <ChevronDown
                size={12}
                className={`${styles.chevron} ${modelOpen ? styles.chevronOpen : ''}`}
              />
            </button>

            {modelOpen ? (
              <div
                role="listbox"
                aria-label={t('providerTitle')}
                className={`${styles.popover} ${styles.modelPopover}`}
              >
                {PROVIDER_META.map((opt) => {
                  const selected = opt.id === settings.provider;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => onUpdateSettings({ provider: opt.id })}
                      className={`${styles.providerOpt} ${selected ? styles.providerOptActive : ''}`}
                    >
                      <LevelBars level={opt.level} />
                      <span className={styles.providerOptText}>
                        <span className={styles.providerOptName}>{t(opt.labelKey)}</span>
                        <span className={styles.providerOptDesc}>{t(opt.descKey)}</span>
                      </span>
                      {selected ? <Check size={14} /> : null}
                    </button>
                  );
                })}

                {settings.provider !== 'builtin' ? (
                  <div className={styles.providerFields}>
                    {(settings.provider === 'openai' || settings.provider === 'gemini') && (
                      <input
                        type="password"
                        className={styles.fieldInput}
                        placeholder={t('apiKeyPlaceholder', {
                          provider: settings.provider.toUpperCase(),
                        })}
                        value={settings.apiKey}
                        onChange={(e) => onUpdateSettings({ apiKey: e.target.value })}
                      />
                    )}
                    <input
                      type="text"
                      className={styles.fieldInput}
                      placeholder={t('modelPlaceholder')}
                      value={settings.model}
                      onChange={(e) => onUpdateSettings({ model: e.target.value })}
                    />
                    {(settings.provider === 'ollama' || settings.provider === 'openai') && (
                      <input
                        type="url"
                        className={styles.fieldInput}
                        placeholder={t('baseUrlPlaceholder')}
                        value={settings.baseUrl}
                        onChange={(e) => onUpdateSettings({ baseUrl: e.target.value })}
                      />
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <span
            className={`${styles.charCount} ${nearLimit ? styles.charCountNear : ''}`}
          >
            {text.length}/{MAX_LENGTH}
          </span>

          <button
            type="button"
            onClick={sending ? onStop : handleSend}
            disabled={!sending && !canSend}
            aria-label={sending ? t('stopBtn') : t('sendBtn')}
            className={`${styles.sendBtn} ${sending ? styles.sendBtnSending : ''}`}
          >
            {sending ? <span aria-hidden className={styles.spinRing} /> : null}
            {sending ? <Square size={12} fill="currentColor" /> : <ArrowUp size={15} strokeWidth={2.4} />}
          </button>
        </div>
      </div>

      <p className={styles.shortcutHint}>
        <kbd className={styles.kbd}>Enter</kbd> {t('hintSend')} ·{' '}
        <kbd className={styles.kbd}>Shift + Enter</kbd> {t('hintNewline')}
      </p>
    </div>
  );
}
