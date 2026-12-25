/**
 * @file data-notice.ts
 * @description Who has seen, in this browser, that EzCV AI sends the CV to Google. Kept outside
 * the account's own data, so that neither signing out nor a sign-in for this session only brings
 * the notice back. It holds the account's random id and nothing else.
 */

import { readClientUserCookie } from '@/lib/workspace/types';

import { createSeenNotices } from './seen-notices';

const notices = createSeenNotices(() => window.localStorage);
const readerId = () => readClientUserCookie()?.id ?? 'guest';

export const subscribeDataNotice = notices.subscribe;
export const isDataNoticeSeen = () => notices.isSeen(readerId());
export const markDataNoticeSeen = () => notices.markSeen(readerId());
