/**
 * @file dal.ts
 * @description Data Access Layer (DAL) for authoritative server-side session verification.
 */

import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { jwtVerify } from 'jose';
import { getJwtSecretBytes } from '@/lib/env.server';

export interface VerifiedSession {
  isAuth: true;
  userId: string;
  role: string;
}

export const verifySession = cache(async (): Promise<VerifiedSession> => {
  const cookieStore = await cookies();
  const token = cookieStore.get('access_token')?.value;

  if (!token) {
    redirect('/login');
  }

  const secretBytes = getJwtSecretBytes();
  if (secretBytes.length === 0) {
    redirect('/login');
  }

  try {
    const { payload } = await jwtVerify(token, secretBytes, {
      algorithms: ['HS256'],
      issuer: 'ezcv-api',
      audience: 'ezcv-web',
    });
    if (!payload.sub) {
      redirect('/login');
    }
    return {
      isAuth: true,
      userId: payload.sub,
      role: typeof payload.role === 'string' ? payload.role : 'user',
    };
  } catch {
    redirect('/login');
  }
});
