import type { AiChatEvent } from '@/contracts/ai.contract';
import { CLIENT_API_BASE_URL, refreshClientSession } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { ChatFailure, noticeForStatus, readChatEvents } from './chat-stream';

/**
 * Asks the AI and gives its answer piece by piece. `apiClient` reads whole answers only, so the
 * one retry after an expired session is repeated here. What the server says about a failure is not
 * passed on: it is English and may quote the request.
 */
export async function* openChatReply(body: object, signal: AbortSignal): AsyncGenerator<AiChatEvent> {
  await ensureSession();
  const post = () =>
    fetch(`${CLIENT_API_BASE_URL}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      signal,
      body: JSON.stringify(body),
    }).catch(() => {
      throw new ChatFailure('offline');
    });

  let response = await post();
  if (response.status === 401 && (await refreshClientSession()) === 'refreshed') response = await post();
  if (!response.ok || !response.body) throw new ChatFailure(noticeForStatus(response.status));
  yield* readChatEvents(response.body);
}
