import type { AiChatAttachment, AiChatEvent, AiProvider } from '@/contracts/ai.contract';
import {
  creditsNow,
  failureFrom,
  findChatCredit,
  markDataNoticeSeen,
  recheckCredits,
  refreshCredits,
  requestChoice,
} from '@/features/ai-credits';
import { ApiError, CLIENT_API_BASE_URL, refreshClientSession } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';

import type { Question, ReplyRequest } from './chat-session';
import { ChatRefusal, readChatEvents } from './chat-stream';

/**
 * Sends the question. `apiClient` reads whole answers only, so the one retry after an expired
 * session is repeated here.
 */
async function openChat(body: object, signal: AbortSignal): Promise<Response & { body: ReadableStream<Uint8Array> }> {
  const post = () =>
    fetch(`${CLIENT_API_BASE_URL}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      signal,
      body: JSON.stringify(body),
    });

  let response = await post();
  if (response.status === 401 && (await refreshClientSession()) === 'refreshed') response = await post();
  if (!response.ok || !response.body) {
    const answer = await response.json().catch(() => ({}));
    throw new ApiError(response.status, answer.code ?? 'UNKNOWN_ERROR', response.statusText, undefined, undefined, answer);
  }
  return response as Response & { body: ReadableStream<Uint8Array> };
}

function serverTime(response: Response): Date | null {
  const date = new Date(response.headers.get('Date') ?? '');
  return Number.isNaN(date.getTime()) ? null : date;
}

interface ChatQuestion {
  text: string;
  attachments: AiChatAttachment[];
  /** What the AI gets to see of the CV, and the language of the answer. */
  context: object;
}

/** A question to whichever AI is chosen when it is sent. */
export function chatQuestion({ text, attachments, context }: ChatQuestion): Question {
  let provider: AiProvider | undefined;
  let openedAt: Date | null = null;

  async function* openReply({ history, signal }: ReplyRequest): AsyncGenerator<AiChatEvent> {
    await ensureSession();
    const choice = await requestChoice();
    signal.throwIfAborted();
    provider = choice.provider;
    const takesCredit = provider === 'ezcv';
    const seen = creditsNow().overview;

    let response;
    try {
      response = await openChat({ ...context, ...choice, messages: history, attachments }, signal);
    } catch (error) {
      const failure = failureFrom(error, provider, seen);
      if (failure.credit === 'checking') recheckCredits();
      else if (takesCredit) void refreshCredits();
      throw new ChatRefusal(failure);
    }

    openedAt = serverTime(response);
    let isWhole = false;
    try {
      for await (const event of readChatEvents(response.body)) {
        isWhole ||= event.type === 'done' || event.type === 'error';
        yield event;
      }
    } finally {
      if (takesCredit) {
        markDataNoticeSeen();
        // The server notices only a moment later that nobody is reading any more.
        if (isWhole) void refreshCredits();
        else recheckCredits();
      }
    }
  }

  return {
    text,
    attachments,
    get provider() {
      return provider;
    },
    openReply,
    findCredit(hasContent) {
      if (provider !== 'ezcv' || creditsNow().overview?.unlimited) return undefined;
      return findChatCredit(openedAt, hasContent);
    },
  };
}
