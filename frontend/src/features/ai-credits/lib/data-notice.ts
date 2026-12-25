/**
 * @file data-notice.ts
 * @description Who has seen, in this browser, that EzCV AI sends the CV to Google. Kept beside
 * the account's data and not in it, so that signing out does not bring the notice back.
 */

import { readClientUserCookie } from '@/lib/workspace/types';
import { getWorkspaceScope } from '@/lib/workspace/storage';

import { createSeenNotices } from './seen-notices';

const notices = createSeenNotices(() => getWorkspaceScope().storage);
const readerId = () => readClientUserCookie()?.id ?? 'guest';

export const subscribeDataNotice = notices.subscribe;
export const isDataNoticeSeen = () => notices.isSeen(readerId());
export const markDataNoticeSeen = () => notices.markSeen(readerId());
