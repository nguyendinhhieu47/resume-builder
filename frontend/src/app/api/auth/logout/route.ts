/**
 * @file route.ts
 * @description POST /api/auth/logout, for tabs opened before signing out moved to
 * DELETE /api/auth/refresh. The refresh token's cookie is not sent here, so this ends the session
 * only while the access token is valid.
 */

import { handleLogout } from '@/lib/auth/logout-request';

export async function POST(request: Request) {
  return handleLogout(request);
}
