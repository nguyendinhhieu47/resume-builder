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
  name: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name must not exceed 100 characters'),
  email: z
    .string()
    .email('Please enter a valid email address')
    .max(255, 'Email must not exceed 255 characters'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must not exceed 128 characters'),
});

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
});

/* =========================================================================
 * INFERRED TYPES
 * ========================================================================= */

/** Login form input type. */
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

/** Registration form input type. */
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

/** Authenticated user profile type. */
export type AuthUser = z.infer<typeof AuthUserSchema>;

/** Authentication response type (tokens + user). */
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export type GuestSummary = z.infer<typeof GuestSummarySchema>;
