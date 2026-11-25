/**
 * @file env.ts
 * @description Type-safe environment variable validation using Zod.
 *
 * This module validates ALL required environment variables at build/start time,
 * preventing cryptic runtime errors from missing configuration. It uses Zod schemas
 * to enforce type constraints and provides clear error messages.
 *
 * Usage:
 * ```ts
 * import { env } from '@/lib/env';
 * const apiUrl = env.NEXT_PUBLIC_API_URL;
 * ```
 *
 * Environment Variable Categories:
 * - Server-only: Never exposed to browser (JWT_SECRET_KEY)
 * - Public: Prefixed with NEXT_PUBLIC_ and available client-side
 *
 * @see https://nextjs.org/docs/app/building-your-application/configuring/environment-variables
 */

import { z } from 'zod';

/**
 * Schema for server-side environment variables.
 * These are NEVER exposed to the browser and contain sensitive secrets.
 */
const serverSchema = z.object({
  JWT_SECRET_KEY: z
    .string()
    .min(16, 'JWT_SECRET_KEY must be at least 16 characters for security'),
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
});

/**
 * Schema for public (client-safe) environment variables.
 * All keys MUST be prefixed with NEXT_PUBLIC_.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_USE_MOCK: z
    .string()
    .default('false')
    .transform((val) => val === 'true'),
  NEXT_PUBLIC_API_URL: z
    .string()
    .url('NEXT_PUBLIC_API_URL must be a valid URL')
    .default('http://localhost:8080/api/v1'),
  NEXT_PUBLIC_SSE_URL: z
    .string()
    .url('NEXT_PUBLIC_SSE_URL must be a valid URL')
    .default('http://localhost:8080/api/v1/events'),
});

/**
 * Combined environment schema merging server and public variables.
 */
const envSchema = serverSchema.merge(publicSchema);

/**
 * Validated and typed environment variables.
 *
 * Access this object instead of `process.env` directly to guarantee
 * type safety and early failure on misconfiguration.
 *
 * @throws {ZodError} If any required environment variable is missing or invalid.
 */
function validateEnv() {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error(
      '❌ Invalid environment variables:',
      JSON.stringify(parsed.error.flatten().fieldErrors, null, 2)
    );

    throw new Error(
      'Invalid environment variables. Check the console output above for details.'
    );
  }

  return parsed.data;
}

/**
 * Validated environment configuration object.
 * Use this instead of raw `process.env` access throughout the application.
 */
export const env = validateEnv();

/**
 * Type-safe environment variable types for external consumption.
 */
export type Env = z.infer<typeof envSchema>;
