/**
 * @file auth-form.ts
 * @description Pure decisions of the sign-in and sign-up forms. Every value returned is a key in
 * `workspace.auth` or `common.auth`; the components only translate it.
 */

import {
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  NewPasswordSchema,
  RegisterRequestSchema,
  type GuestSummary,
} from '../../../contracts/auth.contract.ts';
import { normalizeCode } from '../../../lib/account-code.ts';

export type AuthField = 'name' | 'email' | 'password' | 'confirmPassword' | 'code';

export type AuthErrorKey =
  | 'emailRequired'
  | 'emailInvalid'
  | 'emailTooLong'
  | 'passwordRequired'
  | 'passwordTooShort'
  | 'passwordTooLong'
  | 'nameRequired'
  | 'nameTooShort'
  | 'nameTooLong'
  | 'confirmRequired'
  | 'passwordMismatch'
  | 'codeRequired'
  | 'codeIncomplete'
  | 'invalidCredentials'
  | 'emailTaken'
  | 'alreadyRegistered'
  | 'tooManyAttempts'
  | 'serviceUnavailable'
  | 'signInFailed'
  | 'registrationFailed';

export type AuthFieldErrors = Partial<Record<AuthField, AuthErrorKey>>;

type SchemaField = 'name' | 'email' | 'password';

const SCHEMA_KEYS: Record<SchemaField, Record<'short' | 'long' | 'format', AuthErrorKey>> = {
  name: { short: 'nameTooShort', long: 'nameTooLong', format: 'nameRequired' },
  email: { short: 'emailInvalid', long: 'emailTooLong', format: 'emailInvalid' },
  password: { short: 'passwordTooShort', long: 'passwordTooLong', format: 'passwordRequired' },
};

/** The request schema the server action applies, read as one error per field. */
function schemaErrors(
  schema: typeof LoginRequestSchema | typeof RegisterRequestSchema | typeof ForgotPasswordRequestSchema,
  values: Record<string, string>
): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const result = schema.safeParse(values);
  if (result.success) return errors;
  for (const issue of result.error.issues) {
    const field = issue.path[0] as SchemaField;
    const kind = issue.code === 'too_small' ? 'short' : issue.code === 'too_big' ? 'long' : 'format';
    errors[field] ??= SCHEMA_KEYS[field][kind];
  }
  return errors;
}

export function validateLogin(values: { email: string; password: string }): AuthFieldErrors {
  const errors = schemaErrors(LoginRequestSchema, values);
  if (!values.email) errors.email = 'emailRequired';
  if (!values.password) errors.password = 'passwordRequired';
  return errors;
}

export function validateRegister(values: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}): AuthFieldErrors {
  const { confirmPassword, ...request } = values;
  const name = request.name.trim();
  // Spaces alone are not a name; the schema would count them.
  const errors = schemaErrors(RegisterRequestSchema, { ...request, name });
  if (!name) errors.name = 'nameRequired';
  if (!request.email) errors.email = 'emailRequired';
  if (!request.password) errors.password = 'passwordRequired';
  if (!confirmPassword) errors.confirmPassword = 'confirmRequired';
  else if (confirmPassword !== request.password) errors.confirmPassword = 'passwordMismatch';
  return errors;
}

export function validateForgot(values: { email: string }): AuthFieldErrors {
  if (!values.email) return { email: 'emailRequired' };
  return schemaErrors(ForgotPasswordRequestSchema, values);
}

/** What is wrong with a code as typed, or undefined. */
export function codeProblem(code: string): 'codeRequired' | 'codeIncomplete' | undefined {
  if (!code) return 'codeRequired';
  return normalizeCode(code) ? undefined : 'codeIncomplete';
}

export function validateReset(values: { code: string; password: string }): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const code = codeProblem(values.code);
  if (code) errors.code = code;
  if (!values.password) {
    errors.password = 'passwordRequired';
  } else {
    const issue = NewPasswordSchema.safeParse(values.password).error?.issues[0];
    if (issue) errors.password = issue.code === 'too_big' ? 'passwordTooLong' : 'passwordTooShort';
  }
  return errors;
}

export function firstInvalid(errors: AuthFieldErrors, order: AuthField[]): AuthField | undefined {
  return order.find((field) => errors[field]);
}

/** The server answers in English; these are its messages (backend identity module, auth.action). */
const SERVER_MESSAGES: Record<string, AuthErrorKey> = {
  'Invalid email or password': 'invalidCredentials',
  'Email already registered': 'emailTaken',
  'This session is already linked to a registered account': 'alreadyRegistered',
  'Authentication service is currently unavailable': 'serviceUnavailable',
  'Password must be at most 72 bytes': 'passwordTooLong',
  'Valid email address is required': 'emailInvalid',
};

export function authErrorKey(error: string | undefined, fallback: AuthErrorKey): AuthErrorKey {
  if (!error) return fallback;
  if (error.startsWith('Too many ')) return 'tooManyAttempts';
  return SERVER_MESSAGES[error] ?? fallback;
}

export type MergeSummary =
  | { key: 'mergeBoth'; values: { docs: number; apps: number } }
  | { key: 'mergeDocs'; values: { docs: number } }
  | { key: 'mergeApps'; values: { apps: number } };

/** What a signing-in guest is offered to keep, or null when there is nothing. */
export function mergeSummary(summary: GuestSummary | null): MergeSummary | null {
  if (!summary) return null;
  const { documentsCount: docs, applicationsCount: apps } = summary;
  if (docs > 0 && apps > 0) return { key: 'mergeBoth', values: { docs, apps } };
  if (docs > 0) return { key: 'mergeDocs', values: { docs } };
  if (apps > 0) return { key: 'mergeApps', values: { apps } };
  return null;
}

/** What is known of a guest's work: not loaded yet, not loadable, or counted. */
export type GuestLoad = 'loading' | 'failed' | GuestSummary;

/** The checkbox on screen: none, one without counts, or one with them. */
export function mergeView(load: GuestLoad): MergeSummary | { key: 'mergeUnknown'; values?: never } | null {
  if (load === 'loading') return null;
  if (load === 'failed') return { key: 'mergeUnknown' };
  return mergeSummary(load);
}

/** A failed reload does not take away counts the person can already see. */
export function nextShown(shown: GuestLoad, incoming: GuestLoad): GuestLoad {
  if (incoming === 'failed' && typeof shown === 'object' && mergeSummary(shown)) return shown;
  return incoming;
}

export type MergeDecision =
  | { send: true; mergeGuest: boolean; shows: GuestLoad }
  | { send: false; reason: 'ask' | 'unreachable'; shows: GuestLoad };

/**
 * A guest signs in. `shown` is what was on screen at the press, `fresh` the reload made just before
 * sending, `warned` that the last reload had failed and the page says so.
 * Sending mergeGuest false deletes the guest's work, so it is sent only when the person unticked
 * the box or there is nothing; a choice they have not been shown is not sent at all. A failed
 * reload may mean an expired token, which would leave the work behind: hold once before that.
 */
export function decideMerge(shown: GuestLoad, fresh: GuestLoad, checked: boolean, warned: boolean): MergeDecision {
  const shows = nextShown(shown, fresh);
  if (!mergeView(shows)) return { send: true, mergeGuest: false, shows };
  if (fresh === 'failed' && checked && !warned) return { send: false, reason: 'unreachable', shows };
  if (!mergeView(shown)) return { send: false, reason: 'ask', shows };
  return { send: true, mergeGuest: checked, shows };
}
