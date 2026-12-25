const PROTECTED_PREFIXES = ['/account', '/history', '/settings'];
/**
 * Pages that decide themselves; the API guards the data. AI Agents says what it is for and offers
 * sign-in. The account and credits pages send visitors to sign in, but not a person whose access
 * token has only expired, which the proxy cannot tell apart.
 */
const OPEN_PATHS = ['/settings/integrations', '/settings/account', '/settings/credits'];

/** Whether the proxy sends a visitor without a session to sign in first. */
export function isProtectedPath(pathname: string): boolean {
  const open = OPEN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  return !open && PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}
