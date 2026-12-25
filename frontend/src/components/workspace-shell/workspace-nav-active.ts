export type WorkspaceItemId = 'documents' | 'templates' | 'applications' | 'agents' | 'trash' | 'credits' | 'account';

/** The navigation item of a workspace page. `tab` is the documents page's `?tab=`. */
export function activeWorkspaceItem(pathname: string, tab: string | null): WorkspaceItemId {
  if (pathname.startsWith('/dashboard/templates')) return 'templates';
  if (pathname.startsWith('/applications')) return 'applications';
  if (pathname.startsWith('/settings/account')) return 'account';
  if (pathname.startsWith('/settings/credits')) return 'credits';
  if (pathname.startsWith('/settings')) return 'agents';
  return tab === 'trash' ? 'trash' : 'documents';
}
