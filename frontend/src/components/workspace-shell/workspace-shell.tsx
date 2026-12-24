'use client';

import { Suspense, useState, type ReactNode } from 'react';

import { PageHeaderAccountContext } from '@/components/page-header';

import { AccountMenu } from './account-menu';
import { ClearSessionDialog } from './clear-session-dialog';
import { useWorkspaceSession } from './use-workspace-session';
import { WorkspaceBar, WorkspaceRail } from './workspace-nav';
import styles from './workspace-shell.module.css';

export interface WorkspaceShellProps {
  children: ReactNode;
}

/**
 * The frame of the workspace pages: a rail from 640px, a bottom bar below. The account menu is in
 * the rail, or in the page's `PageHeader` on phones; CSS shows one of the two.
 */
export function WorkspaceShell({ children }: WorkspaceShellProps) {
  const session = useWorkspaceSession();
  const [isClearOpen, setClearOpen] = useState(false);
  const account = { session, onClearGuestSession: () => setClearOpen(true) };

  return (
    <div className={styles.shell}>
      <Suspense fallback={null}>
        <WorkspaceRail account={<AccountMenu {...account} placement="right bottom" />} />
      </Suspense>
      <div className={styles.main}>
        <PageHeaderAccountContext value={<AccountMenu {...account} placement="bottom end" />}>
          <div className={styles.content}>{children}</div>
        </PageHeaderAccountContext>
        <Suspense fallback={null}>
          <WorkspaceBar isRegistered={session.account.kind === 'user'} />
        </Suspense>
      </div>
      <ClearSessionDialog
        isOpen={isClearOpen}
        onOpenChange={setClearOpen}
        onConfirm={session.clearGuestSession}
      />
    </div>
  );
}
