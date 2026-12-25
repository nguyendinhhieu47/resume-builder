/**
 * @file chat-stream.ts
 * @description Reads the AI's answer as it comes in, and names the ways it can fail.
 */

import type { AiChatEvent } from '../../../contracts/ai.contract.ts';
import type { AiFailure, CreditOutcome } from '@/features/ai-credits';

/**
 * Why an answer is missing or incomplete; the panel has the words (`workbench.ai.notice`).
 * `offline`, `session` and `busy` are only in chats stored before refused questions went back.
 */
export type ChatNotice = 'stopped' | 'cut' | 'offline' | 'session' | 'busy' | 'provider' | 'failed';

/** The question was refused, or never reached the AI, so there is no answer to show it in. */
export class ChatRefusal extends Error {
  readonly failure: AiFailure;
  /** While the credit is `checking`: what became of it. */
  readonly later?: Promise<CreditOutcome>;

  constructor(failure: AiFailure, later?: Promise<CreditOutcome>) {
    super(failure.code);
    this.failure = failure;
    this.later = later;
  }
}

function* eventsIn(frame: string): Generator<AiChatEvent> {
  for (const line of frame.split('\n')) {
    if (!line.trimStart().startsWith('data:')) continue;
    try {
      yield JSON.parse(line.trim().slice(5)) as AiChatEvent;
    } catch {
      // Not ours; the next one may be.
    }
  }
}

export async function* readChatEvents(stream: ReadableStream<Uint8Array>): AsyncGenerator<AiChatEvent> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = done ? '' : (frames.pop() ?? '');
      for (const frame of frames) yield* eventsIn(frame);
      if (done) return;
    }
  } finally {
    // Whoever stops reading early, after an error event for one, wants no more: let the server know.
    reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
