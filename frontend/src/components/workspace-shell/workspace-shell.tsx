'use client';

import { Suspense, useRef, useState, type ReactNode } from 'react';

import { PageHeaderAccountContext } from '@/components/page-header';

import { AccountMenu } from './account-menu';
import { ClearSessionDialog } from './clear-session-dialog';
import { ConfirmEmailNotice } from './confirm-email-notice';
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
  const content = useRef<HTMLDivElement>(null);

  return (
    <div className={styles.shell}>
      <Suspense fallback={null}>
        <WorkspaceRail account={<AccountMenu {...account} placement="right bottom" />} />
      </Suspense>
      <div className={styles.main}>
        <Suspense fallback={null}>
          {/* The close button goes with the notice: focus must not fall to the top of the document. */}
          <ConfirmEmailNotice onClose={() => content.current?.focus({ preventScroll: true })} />
        </Suspense>
        <PageHeaderAccountContext value={<AccountMenu {...account} placement="bottom end" />}>
          <div ref={content} tabIndex={-1} className={styles.content}>
            {children}
          </div>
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
