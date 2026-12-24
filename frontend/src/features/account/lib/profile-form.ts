/**
 * @file profile-form.ts
 * @description The name and username form of the account page. Pure. Messages are keys of
 * `workspace.auth`.
 */

import { accountErrorMessage, type AccountErrorMessage } from '../../../lib/auth/account-errors.ts';
import type { AccountRefusal } from '../../../lib/auth/account-result.ts';
import { usernameProblem, type UsernameProblem } from './username.ts';

export interface ProfileValues {
  name: string;
  username: string;
}

/** What was typed; null while a field is as the account has it. */
export type ProfileDraft = { [Field in keyof ProfileValues]: ProfileValues[Field] | null };

export type ProfileErrors = Partial<Record<keyof ProfileValues, AccountErrorMessage>>;

export const UNTOUCHED: ProfileDraft = { name: null, username: null };

const NAME_MIN = 2;
const NAME_MAX = 100;

const USERNAME_KEYS: Record<UsernameProblem, string> = {
  length: 'usernameLength',
  format: 'usernameFormat',
  reserved: 'usernameReserved',
};

export function shownProfile(account: ProfileValues, draft: ProfileDraft): ProfileValues {
  return { name: draft.name ?? account.name, username: draft.username ?? account.username };
}

/** What saving would send: only what differs, so that it cannot undo a change from another tab. */
export function profileChanges(account: ProfileValues, draft: ProfileDraft): Partial<ProfileValues> {
  const changes: Partial<ProfileValues> = {};
  const name = draft.name?.trim();
  const username = draft.username?.trim();
  if (name !== undefined && name !== account.name) changes.name = name;
  if (username !== undefined && username !== account.username) changes.username = username;
  return changes;
}

function nameProblem(name: string): string | null {
  if (!name) return 'nameRequired';
  // Characters, as the server counts them, not UTF-16 units.
  const { length } = [...name];
  if (length < NAME_MIN) return 'nameTooShort';
  return length > NAME_MAX ? 'nameTooLong' : null;
}

export function profileProblems({ name, username }: Partial<ProfileValues>): ProfileErrors {
  const errors: ProfileErrors = {};
  const inName = name === undefined ? null : nameProblem(name);
  if (inName) errors.name = { key: inName };
  const inUsername = username === undefined ? null : usernameProblem(username);
  if (inUsername) errors.username = { key: USERNAME_KEYS[inUsername] };
  return errors;
}

export function profileRefused({ code, meta }: AccountRefusal): {
  errors: ProfileErrors;
  formError: AccountErrorMessage | null;
} {
  const message = accountErrorMessage(code, meta);
  if (code.startsWith('USERNAME_')) return { errors: { username: message }, formError: null };
  return { errors: {}, formError: message };
}
