'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { BriefcaseBusiness, Ellipsis, Files, LayoutTemplate, Plug, Sparkles, Trash2, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { LogoMark } from '@/components/logo-mark';
import { NavigationBar } from '@/components/navigation-bar';
import { NavigationRail, type NavigationLinkItem } from '@/components/navigation-rail';

import { WorkspaceMoreSheet } from './workspace-more-sheet';
import { activeWorkspaceItem, type WorkspaceItemId } from './workspace-nav-active';
import styles from './workspace-nav.module.css';

function useWorkspaceItems() {
  const t = useTranslations('common.workspace');
  const pathname = usePathname();
  const tab = useSearchParams().get('tab');

  const item = (id: WorkspaceItemId, label: string, icon: ReactNode, href: string): NavigationLinkItem => ({
    id,
    label,
    icon,
    href,
  });

  return {
    label: t('label'),
    more: t('more'),
    activeId: activeWorkspaceItem(pathname, tab),
    documents: item('documents', t('documents'), <Files />, '/dashboard'),
    templates: item('templates', t('templates'), <LayoutTemplate />, '/dashboard/templates'),
    applications: item('applications', t('jobTracker'), <BriefcaseBusiness />, '/applications'),
    agents: item('agents', t('integrations'), <Plug />, '/settings/integrations'),
    trash: item('trash', t('trash'), <Trash2 />, '/dashboard?tab=trash'),
    credits: item('credits', t('credits'), <Sparkles />, '/settings/credits'),
    account: item('account', t('account'), <UserRound />, '/settings/account'),
  };
}

/** From 640px: the rail at the side, with the account menu at its bottom. */
export function WorkspaceRail({ account }: { account: ReactNode }) {
  const { label, activeId, documents, templates, applications, agents, trash } = useWorkspaceItems();

  return (
    <div className={styles.railSlot}>
      <NavigationRail
        className={styles.rail}
        aria-label={label}
        activeId={activeId}
        header={
          <Link href="/dashboard" className={styles.logo} aria-label="EzCV">
            <LogoMark size={34} />
          </Link>
        }
        items={[documents, templates, applications, agents]}
        bottomItems={[trash]}
        footer={account}
      />
    </div>
  );
}

/** Below 640px: the bar at the bottom. "More" opens the destinations that do not fit. */
export function WorkspaceBar({ isRegistered }: { isRegistered: boolean }) {
  const { label, more, activeId, documents, templates, applications, agents, trash, credits, account } = useWorkspaceItems();
  const [isMoreOpen, setMoreOpen] = useState(false);
  // The credits and account pages are for registered people, as in the account menu.
  const inMore = isRegistered ? [agents, trash, credits, account] : [agents, trash];
  const isInMore = inMore.some((item) => item.id === activeId);

  return (
    <div className={styles.barSlot}>
      <NavigationBar
        aria-label={label}
        activeId={isInMore ? 'more' : activeId}
        items={[
          documents,
          templates,
          applications,
          {
            id: 'more',
            label: more,
            icon: <Ellipsis />,
            hasPopup: 'dialog',
            isExpanded: isMoreOpen,
            onPress: () => setMoreOpen(true),
          },
        ]}
      />
      <WorkspaceMoreSheet
        items={inMore}
        activeId={activeId}
        isOpen={isMoreOpen}
        onOpenChange={setMoreOpen}
      />
    </div>
  );
}
