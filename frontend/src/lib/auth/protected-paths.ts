const PROTECTED_PREFIXES = ['/account', '/history', '/settings'];
/** Open to guests: the page says what it is for and offers sign-in; the API guards the data. */
const OPEN_PATHS = ['/settings/integrations'];

/** Whether the proxy sends a visitor without a session to sign in first. */
export function isProtectedPath(pathname: string): boolean {
  const open = OPEN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  return !open && PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}
