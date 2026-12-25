/**
 * @file register-account.ts
 * @description Signing up. The server turns a guest into the new account together with all of
 * their work, so an account that must not get it is made without them.
 */

export interface AuthRequest {
  path: '/auth/login' | '/auth/register';
  payload: Record<string, unknown>;
  /** Whether the server is told who the guest is. */
  asGuest: boolean;
}

type Answer<T> = { ok: true; data: T } | { ok: false; error: string };

export async function registerAccount<T extends object>(
  call: (request: AuthRequest) => Promise<Answer<T>>,
  input: { name: string; email: string; password: string; locale: string },
  { isGuestDropped }: { isGuestDropped: boolean }
): Promise<Answer<T>> {
  const created = await call({ path: '/auth/register', payload: input, asGuest: !isGuestDropped });
  if (!created.ok || !isGuestDropped) return created;
  // Signing in without keeping the guest's work is what deletes it on the server.
  const { email, password } = input;
  const signedIn = await call({ path: '/auth/login', payload: { email, password, mergeGuest: false }, asGuest: true });
  // The account exists either way; the server removes a guest who never comes back.
  // Only the sign-up says whether the email with the code went out.
  return signedIn.ok ? { ok: true, data: { ...created.data, ...signedIn.data } } : created;
}
