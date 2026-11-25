/**
 * @file route.ts
 * @description BFF Route Handler for User Logout.
 *
 * Endpoint: POST /api/auth/logout
 * Clears both access_token and path-restricted refresh_token cookies.
 */

import { NextResponse } from 'next/server';

import { clearAuthCookies } from '@/lib/auth/session';

/**
 * Handles user logout requests.
 *
 * @returns JSON response confirming termination
 */
export async function POST() {
  await clearAuthCookies();
  return NextResponse.json({ success: true, message: 'Session cleared' });
}
