/**
 * @file pick-messages.ts
 * @description Selects top-level namespaces from a next-intl message tree so a
 * provider only serializes the messages its subtree actually uses.
 */

import type { AbstractIntlMessages } from 'next-intl';

export function pickMessages(
  messages: AbstractIntlMessages,
  namespaces: string[],
): AbstractIntlMessages {
  const picked: AbstractIntlMessages = {};
  for (const ns of namespaces) {
    if (Object.prototype.hasOwnProperty.call(messages, ns)) {
      picked[ns] = messages[ns];
    }
  }
  return picked;
}
