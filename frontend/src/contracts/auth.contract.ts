/**
 * @file auth.contract.ts
 * @description Authentication domain contracts (Zod schemas & TypeScript types).
 *
 * This file is the Single Source of Truth for all authentication-related
 * data structures exchanged between the frontend and backend.
 *
 * Schemas defined here are used for:
 * - Runtime validation of API responses via `apiClient`
 * - Form input validation in Server Actions
 * - TypeScript type inference (no manual type duplication needed)
 *
 * Naming Convention:
 * - Schema: `<Name>Schema` (e.g., `LoginRequestSchema`)
 * - Inferred Type: `<Name>` (e.g., `LoginRequest`)
 *
 * @see src/lib/api-client.ts for runtime schema validation
 * @see src/features/auth/actions/ for auth Server Actions
 */

import { z } from 'zod';

/* =========================================================================
 * REQUEST SCHEMAS
 * ========================================================================= */

/** The server hashes with bcrypt, which reads 72 bytes and rejects longer passwords. */
export const PASSWORD_MAX_BYTES = 72;
export const PASSWORD_MIN_CHARACTERS = 8;

/**
 * Schema for a password being set, with the server's own limits: characters are Unicode code
 * points and the maximum is in bytes, neither of which `min` and `max` count.
 */
export const NewPasswordSchema = z.string().superRefine((password, ctx) => {
  if ([...password].length < PASSWORD_MIN_CHARACTERS) {
    ctx.addIssue({
      code: 'too_small',
      origin: 'string',
      minimum: PASSWORD_MIN_CHARACTERS,
      inclusive: true,
      message: `Password must be at least ${PASSWORD_MIN_CHARACTERS} characters`,
    });
  } else if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    ctx.addIssue({
      code: 'too_big',
      origin: 'string',
      maximum: PASSWORD_MAX_BYTES,
      inclusive: true,
      message: `Password must be at most ${PASSWORD_MAX_BYTES} bytes`,
    });
  }
});

const NAME_MIN_CHARACTERS = 2;
const NAME_MAX_CHARACTERS = 100;

/** A person's name being set, by the server's rules (`CleanAccountName`): trimmed, in code points. */
export const AccountNameSchema = z
  .string()
  .trim()
  .superRefine((name, ctx) => {
    const { length } = [...name];
    if (length < NAME_MIN_CHARACTERS) {
      ctx.addIssue({
        code: 'too_small',
        origin: 'string',
        minimum: NAME_MIN_CHARACTERS,
        inclusive: true,
        message: `Name must be at least ${NAME_MIN_CHARACTERS} characters`,
      });
    } else if (length > NAME_MAX_CHARACTERS) {
      ctx.addIssue({
        code: 'too_big',
        origin: 'string',
        maximum: NAME_MAX_CHARACTERS,
        inclusive: true,
        message: `Name must not exceed ${NAME_MAX_CHARACTERS} characters`,
      });
    }
  });

/** What every username looks like, however old (`IsUsernameShaped` in the backend). */
export const USERNAME_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Schema for login form submission.
 */
export const LoginRequestSchema = z.object({
  email: z
    .string()
    .email('Please enter a valid email address')
    .max(255, 'Email must not exceed 255 characters'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must not exceed 128 characters'),
});

/**
 * Schema for user registration form submission.
 */
export const RegisterRequestSchema = z.object({
  name: AccountNameSchema,
  email: z
    .string()
    .email('Please enter a valid email address')
    .max(255, 'Email must not exceed 255 characters'),
  password: NewPasswordSchema,
});

/** Schema for asking for a password reset code. */
export const ForgotPasswordRequestSchema = LoginRequestSchema.pick({ email: true });

/**
 * Schemas of the account page's calls. Names and usernames are checked by the form and the server;
 * these only hold what a Server Action may pass on.
 */
export const UpdateProfileRequestSchema = z.object({
  name: z.string().optional(),
  username: z.string().optional(),
});

export const ChangeEmailRequestSchema = ForgotPasswordRequestSchema.extend({
  currentPassword: z.string().min(1),
});

export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: NewPasswordSchema,
});

export const DeleteAccountRequestSchema = z.object({ currentPassword: z.string().min(1) });

/* =========================================================================
 * RESPONSE SCHEMAS
 * ========================================================================= */

/**
 * Schema for the authenticated user profile returned after login.
 */
export const AuthUserSchema = z.object({
  id: z.string().uuid(),
  username: z.string().optional(),
  name: z.string(),
  email: z.string().nullable().optional().default(''),
  role: z.enum(['guest', 'user', 'admin']).default('user'),
  isAnonymous: z.boolean().default(false),
  avatarUrl: z.string().nullable().optional(),
  createdAt: z.string(),
  emailVerified: z.boolean().default(false),
  /** Whether this server can send email; without it nobody is asked to confirm an address. */
  emailServiceEnabled: z.boolean().default(false),
  // The next three come with `/auth/me` and the calls that answer like it. The times say when
  // another code may be sent, and are set, even in the past, while the code is live.
  /** For the code that confirms `email`. */
  resendAvailableAt: z.string().nullable().optional(),
  /** The new address of an email change that waits for its code. */
  pendingEmail: z.string().nullable().optional(),
  /** For the code sent to `pendingEmail`. */
  pendingEmailResendAvailableAt: z.string().nullable().optional(),
});

export const GuestSummarySchema = z.object({
  documentsCount: z.number(),
  applicationsCount: z.number(),
});

/**
 * Schema for the authentication response containing tokens and user data.
 */
export const AuthResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: AuthUserSchema,
  /** Registration only: whether the email with the confirmation code went out. */
  verificationSent: z.boolean().optional(),
});

/* =========================================================================
 * INFERRED TYPES
 * ========================================================================= */

/** Login form input type. */
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

/** Registration form input type. */
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;
export type ChangeEmailRequest = z.infer<typeof ChangeEmailRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;
export type DeleteAccountRequest = z.infer<typeof DeleteAccountRequestSchema>;

/** Authenticated user profile type. */
export type AuthUser = z.infer<typeof AuthUserSchema>;

/** Authentication response type (tokens + user). */
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export type GuestSummary = z.infer<typeof GuestSummarySchema>;
