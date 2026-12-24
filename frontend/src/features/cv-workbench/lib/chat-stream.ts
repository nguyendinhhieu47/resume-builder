/**
 * @file chat-stream.ts
 * @description Reads the AI's answer as it comes in, and names the ways it can fail.
 */

import type { AiChatEvent } from '../../../contracts/ai.contract.ts';

/** Why an answer is missing or incomplete; the panel has the words (`workbench.ai.notice`). */
export type ChatNotice = 'stopped' | 'cut' | 'offline' | 'session' | 'busy' | 'provider' | 'failed';

export class ChatFailure extends Error {
  readonly notice: ChatNotice;

  constructor(notice: ChatNotice) {
    super(notice);
    this.notice = notice;
  }
}

export function noticeForStatus(status: number): ChatNotice {
  if (status === 401 || status === 403) return 'session';
  return status === 429 ? 'busy' : 'failed';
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
