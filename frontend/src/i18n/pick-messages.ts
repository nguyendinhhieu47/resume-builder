/**
 * @file pick-messages.ts
 * @description Selects parts of a next-intl message tree, a namespace (`billing`) or a group in one
 * (`workspace.auth`), so a provider only serializes the messages its subtree actually uses.
 */

import type { AbstractIntlMessages } from 'next-intl';

export function pickMessages(
  messages: AbstractIntlMessages,
  namespaces: string[],
): AbstractIntlMessages {
  const picked: AbstractIntlMessages = {};
  for (const name of namespaces) {
    const [space, group] = name.split('.');
    if (!Object.hasOwn(messages, space)) continue;
    const all = messages[space];
    if (!group) {
      picked[space] = all;
    } else if (typeof all === 'object' && Object.hasOwn(all, group) && picked[space] !== all) {
      picked[space] = { ...(picked[space] as AbstractIntlMessages), [group]: all[group] };
    }
  }
  return picked;
}
