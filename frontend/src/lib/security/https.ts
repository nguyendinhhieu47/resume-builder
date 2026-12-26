/**
 * @file https.ts
 * @description Whether visitors reach the site over https. Secure cookies and HSTS both go by it.
 */

type Env = { COOKIE_SECURE?: string; NODE_ENV?: string };

/** COOKIE_SECURE=false lets the local Docker stack, a production build, run over plain http. */
export function isServedOverHttps(env: Env = process.env): boolean {
  return env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production';
}
