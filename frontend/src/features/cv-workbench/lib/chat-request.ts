import type { AiChatEvent } from '@/contracts/ai.contract';
import { CLIENT_API_BASE_URL, refreshClientSession } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { checkAuthor, type WorkOwner } from '@/lib/workspace/work-owner';
import { ChatFailure, noticeForStatus, readChatEvents } from './chat-stream';
import { withoutInventedFigures, type Asked } from './example-figures';

/** What the backend gets; it checks the rest. */
interface ChatBody extends Asked {
  messages?: unknown;
  attachments?: unknown;
}

/**
 * Asks the AI and gives its answer piece by piece. `apiClient` reads whole answers only, so the
 * one retry after an expired session is repeated here. What the server says about a failure is not
 * passed on: it is English and may quote the request. Asks for the `owner` of the CV or not at all.
 */
export async function* openChatReply(
  body: ChatBody,
  signal: AbortSignal,
  owner: WorkOwner,
): AsyncGenerator<AiChatEvent> {
  const post = async () => {
    try {
      await ensureSession();
      checkAuthor(owner);
    } catch {
      throw new ChatFailure('session');
    }
    return fetch(`${CLIENT_API_BASE_URL}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      signal,
      body: JSON.stringify(body),
    }).catch(() => {
      throw new ChatFailure('offline');
    });
  };

  let response = await post();
  if (response.status === 401) {
    const outcome = await refreshClientSession();
    // A guest whose session is over goes on as the next.
    if (outcome === 'refreshed' || owner.isGuest) response = await post();
  }
  if (!response.ok || !response.body) throw new ChatFailure(noticeForStatus(response.status));
  yield* withoutInventedFigures(readChatEvents(response.body), body);
}
