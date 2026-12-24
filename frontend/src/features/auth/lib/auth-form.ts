/**
 * @file auth-form.ts
 * @description Pure decisions of the sign-in and sign-up forms. Every value returned is a key in
 * `workspace.auth` or `common.auth`; the components only translate it.
 */

import { LoginRequestSchema, RegisterRequestSchema } from '../../../contracts/auth.contract.ts';
import type { GuestWork } from '../../../lib/workspace/guest-work.ts';

export type AuthField = 'name' | 'email' | 'password' | 'confirmPassword';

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
  | 'invalidCredentials'
  | 'emailTaken'
  | 'alreadyRegistered'
  | 'tooManyAttempts'
  | 'serviceUnavailable'
  | 'signInFailed'
  | 'registrationFailed';

export type AuthFieldErrors = Partial<Record<AuthField, AuthErrorKey>>;

/** The server hashes with bcrypt, which reads 72 bytes and rejects longer passwords. */
const PASSWORD_MAX_BYTES = 72;

type SchemaField = 'name' | 'email' | 'password';

const SCHEMA_KEYS: Record<SchemaField, Record<'short' | 'long' | 'format', AuthErrorKey>> = {
  name: { short: 'nameTooShort', long: 'nameTooLong', format: 'nameRequired' },
  email: { short: 'emailInvalid', long: 'emailTooLong', format: 'emailInvalid' },
  password: { short: 'passwordTooShort', long: 'passwordTooLong', format: 'passwordRequired' },
};

/** The request schema the server action applies, read as one error per field. */
function schemaErrors(
  schema: typeof LoginRequestSchema | typeof RegisterRequestSchema,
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
  else if (new TextEncoder().encode(request.password).length > PASSWORD_MAX_BYTES) {
    errors.password = 'passwordTooLong';
  }
  if (!confirmPassword) errors.confirmPassword = 'confirmRequired';
  else if (confirmPassword !== request.password) errors.confirmPassword = 'passwordMismatch';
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

/** What is known of a guest's work: not loaded yet, not loadable, or counted. */
export type GuestLoad = 'loading' | 'failed' | GuestWork;

export interface WorkPart {
  key: 'guestCvs' | 'guestLetters' | 'guestApplications';
  count: number;
}

/** What the checkbox names, empty when it cannot say; null for no checkbox. */
export function workView(load: GuestLoad): WorkPart[] | null {
  if (load === 'loading') return null;
  if (load === 'failed') return [];
  const parts: WorkPart[] = [
    { key: 'guestCvs', count: load.cvs },
    { key: 'guestLetters', count: load.letters },
    { key: 'guestApplications', count: load.applications },
  ];
  const found = parts.filter((part) => part.count > 0);
  return found.length > 0 || load.other ? found : null;
}

/** A failed reload does not take away counts the person can already see. */
export function nextShown(shown: GuestLoad, incoming: GuestLoad): GuestLoad {
  return incoming === 'failed' && workView(shown) ? shown : incoming;
}

export type HoldReason = 'mergeAsk' | 'mergeUnreachable' | 'guestEnded';

export type MergeDecision =
  /** `keep` is null when there is nothing to ask about. */
  | { send: true; keep: boolean | null; shows: GuestLoad }
  | { send: false; reason: HoldReason; shows: GuestLoad };

interface MergePress {
  isChecked: boolean;
  /** The last reload had failed and the page says so. */
  isWarned: boolean;
  /** The guest's session ended while the page was open. */
  isEnded: boolean;
}

function isLess(shown: GuestLoad, fresh: GuestLoad): boolean {
  if (typeof shown !== 'object' || typeof fresh !== 'object') return false;
  return (['cvs', 'letters', 'applications'] as const).some((kind) => fresh[kind] < shown[kind]);
}

/**
 * Somebody signs in or up. `shown` is what was on screen at the press, `fresh` the reload made just
 * before sending. Guest work that is not kept is deleted, so nothing is sent before the person saw
 * the choice, nor when less can be kept than it says. A failed reload may mean an expired token,
 * which would leave the work behind: hold once before that.
 */
export function decideMerge(shown: GuestLoad, fresh: GuestLoad, press: MergePress): MergeDecision {
  const { isChecked, isWarned, isEnded } = press;
  const shows = nextShown(shown, fresh);
  const wasAsked = Boolean(workView(shown));
  const hold = (reason: HoldReason): MergeDecision => ({ send: false, reason, shows });

  const isGone = isEnded && wasAsked && (shown === 'failed' || isLess(shown, fresh));
  if (isGone && isChecked) return hold('guestEnded');
  if (!workView(shows)) return { send: true, keep: null, shows };
  if (fresh === 'failed' && isChecked && !isWarned) return hold('mergeUnreachable');
  if (!wasAsked || (isChecked && isLess(shown, fresh))) return hold('mergeAsk');
  return { send: true, keep: isChecked, shows };
}
