'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import type { CvDetail } from '@/contracts/cv.contract';
import { countsCredits } from '@/features/ai-credits';

import type { AiAssistant } from '../../hooks/use-ai-assistant';
import { isNearEnd, parseMessage } from '../../lib/chat-text';
import { ChatMessage } from './chat-message';
import { ChatStart } from './chat-start';
import styles from './chat-thread.module.css';
import hidden from './visually-hidden.module.css';

export interface ChatThreadProps {
  assistant: AiAssistant;
  cv: CvDetail;
  hasJobPost: boolean;
}

/** Tells screen readers about a reply once it is complete, not at every piece of it. */
function Announcer({ chat, choice }: Pick<AiAssistant, 'chat' | 'choice'>) {
  const t = useTranslations('workbench.ai');
  const tCredits = useTranslations('credits');
  const reply = chat.settledId ? chat.messages.find((m) => m.id === chat.settledId) : undefined;
  const words = reply
    ? parseMessage(reply.text).map((line) => line.parts.map((part) => part.text).join('')).join('\n')
    : '';
  const count = reply?.proposals?.length ?? 0;
  // In an element of its own: it is found out later, and must not have the whole answer read again.
  const outcome = reply?.notice && countsCredits(choice.credits) ? reply.credit : undefined;
  return (
    <div className={hidden.hidden}>
      <div role="status">
        {chat.isRunning ? t('statusThinking') : null}
        {reply ? `${t('fromAi')} ${words}` : null}
        {reply?.notice ? ` ${t(`notice.${reply.notice}`)}` : null}
        {reply?.notices?.map((code) => ` ${tCredits(code === 'ANSWER_CUT' ? 'notices.answerCut' : 'notices.inputShortened')}`)}
        {count > 0 ? ` ${t('announceProposals', { count })}` : null}
      </div>
      <div role="status">{outcome ? tCredits(`outcome.${outcome}`) : null}</div>
    </div>
  );
}

export function ChatThread({ assistant, cv, hasJobPost }: ChatThreadProps) {
  const t = useTranslations('workbench.ai');
  const { chat, sendMessage } = assistant;
  const { messages, isRunning } = chat;
  const boxRef = useRef<HTMLDivElement>(null);
  const isFollowing = useRef(true);
  const [isAway, setAway] = useState(false);

  const toEnd = useCallback(() => {
    const box = boxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, []);

  // A new question always comes into view; a reply only for someone who is at the end.
  const questionId = messages.findLast((m) => m.role === 'user')?.id;
  const lastQuestion = useRef(questionId);
  useLayoutEffect(() => {
    if (lastQuestion.current !== questionId) isFollowing.current = true;
    lastQuestion.current = questionId;
    if (isFollowing.current) toEnd();
  }, [messages, questionId, toEnd]);

  // The box shrinks when the composer grows or the keyboard opens.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => {
      if (isFollowing.current) toEnd();
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [toEnd]);

  const onScroll = () => {
    const box = boxRef.current;
    if (!box) return;
    isFollowing.current = isNearEnd(box);
    setAway(!isFollowing.current);
  };

  return (
    <div className={styles.frame}>
      <div
        ref={boxRef}
        role="log"
        aria-live="off"
        aria-label={t('threadAria')}
        aria-busy={isRunning}
        // Scrollable with the keyboard.
        tabIndex={0}
        className={styles.thread}
        onScroll={onScroll}
      >
        {messages.length === 0 ? (
          <ChatStart choice={assistant.choice} onAsk={(prompt) => void sendMessage(prompt)} />
        ) : (
          <ol className={styles.messages}>
            {messages.map((message, index) => (
              <ChatMessage
                key={message.id}
                message={message}
                isRunning={isRunning && index === messages.length - 1}
                cv={cv}
                hasJobPost={hasJobPost}
                assistant={assistant}
              />
            ))}
          </ol>
        )}
      </div>
      {isAway && messages.length > 0 ? (
        <Button
          variant="tonal"
          size="s"
          icon={<ArrowDown />}
          className={styles.latest}
          onPress={() => {
            isFollowing.current = true;
            toEnd();
            boxRef.current?.focus({ preventScroll: true });
          }}
        >
          {t('toLatest')}
        </Button>
      ) : null}
      <Announcer chat={chat} choice={assistant.choice} />
    </div>
  );
}
