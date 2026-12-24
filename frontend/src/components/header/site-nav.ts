/** Decisions of the site header and footer; the components only render them. */

const OWN_SHELLS = ['/dashboard', '/applications', '/settings', '/cv-builder', '/cover-letter-builder'];

function isUnder(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The workspace and the editors draw their own frame, without the site header and footer. */
export function hasOwnShell(pathname: string): boolean {
  return OWN_SHELLS.some((shell) => isUnder(pathname, shell));
}

/** The link's `aria-current`: `page` on the page itself, `true` on the pages below it. */
export function linkCurrent(pathname: string, href: string): 'page' | 'true' | undefined {
  if (pathname === href) return 'page';
  return href !== '/' && isUnder(pathname, href) ? 'true' : undefined;
}

export type AccountLink =
  | { kind: 'signed-out'; href: '/login' }
  | { kind: 'guest'; href: '/register' }
  | { kind: 'signed-in'; href: '/dashboard' };

/** Where the header's account link leads for the current session. */
export function accountLink(user: { isAnonymous?: boolean } | null): AccountLink {
  if (!user) return { kind: 'signed-out', href: '/login' };
  return user.isAnonymous ? { kind: 'guest', href: '/register' } : { kind: 'signed-in', href: '/dashboard' };
}
