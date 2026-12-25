import type { AiChatAttachment, AiChatEvent, AiProvider } from '@/contracts/ai.contract';
import {
  creditsNow,
  failureFrom,
  findChatCredit,
  findLostCredit,
  markDataNoticeSeen,
  recheckCredits,
  refreshCredits,
  requestChoice,
} from '@/features/ai-credits';
import { ApiError, CLIENT_API_BASE_URL, refreshClientSession } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { serverTime } from '@/lib/server-time';
import { checkAuthor, type WorkOwner } from '@/lib/workspace/work-owner';

import type { Question, ReplyRequest } from './chat-state';
import { ChatRefusal, readChatEvents } from './chat-stream';
import { withModelMarks } from './model-text';

/**
 * Sends the question. `apiClient` reads whole answers only, so the one retry after an expired
 * session is repeated here. Asks for the `owner` of the CV or not at all.
 */
async function openChat(
  body: object,
  signal: AbortSignal,
  owner: WorkOwner,
): Promise<Response & { body: ReadableStream<Uint8Array> }> {
  const post = async () => {
    await ensureSession();
    checkAuthor(owner);
    return fetch(`${CLIENT_API_BASE_URL}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      signal,
      body: JSON.stringify(body),
    });
  };

  let response = await post();
  if (response.status === 401) {
    const outcome = await refreshClientSession();
    // A guest whose session is over goes on as the next.
    if (outcome === 'refreshed' || owner.isGuest) response = await post();
  }
  if (!response.ok || !response.body) {
    const answer = await response.json().catch(() => ({}));
    throw new ApiError(response.status, answer.code ?? 'UNKNOWN_ERROR', response.statusText, undefined, undefined, answer);
  }
  return response as Response & { body: ReadableStream<Uint8Array> };
}

interface ChatQuestion {
  text: string;
  attachments: AiChatAttachment[];
  /** What the AI gets to see of the CV, and the language of the answer. */
  context: { content?: unknown };
  /** Whoever has the CV open. */
  owner: WorkOwner;
}

/** A question to whichever AI is chosen when it is sent. */
export function chatQuestion({ text, attachments, context, owner }: ChatQuestion): Question {
  let provider: AiProvider | undefined;
  let openedAt: Date | null = null;

  async function* openReply({ history, signal, onSend }: ReplyRequest): AsyncGenerator<AiChatEvent> {
    let choice;
    try {
      await ensureSession();
      checkAuthor(owner);
      choice = await requestChoice();
    } catch (error) {
      // Nothing was sent, so there is no credit to speak of.
      throw new ChatRefusal(failureFrom(error, 'builtin', null));
    }
    signal.throwIfAborted();
    provider = choice.provider;
    onSend?.();
    const takesCredit = provider === 'ezcv';
    const seen = creditsNow().overview;
    const startedAt = Date.now();

    let response;
    try {
      response = await openChat({ ...context, ...choice, messages: history, attachments }, signal, owner);
    } catch (error) {
      const failure = failureFrom(error, provider, seen);
      if (failure.credit === 'checking') {
        recheckCredits();
        throw new ChatRefusal(failure, findLostCredit('chat', startedAt));
      }
      if (takesCredit) void refreshCredits();
      throw new ChatRefusal(failure);
    }

    openedAt = serverTime(response);
    let isWhole = false;
    try {
      for await (const event of withModelMarks(readChatEvents(response.body), context.content)) {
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
