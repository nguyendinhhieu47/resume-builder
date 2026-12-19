'use client';

import React, { Suspense, useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Briefcase,
  Cpu,
  FileText,
  Home,
  LayoutTemplate,
  Moon,
  MoreHorizontal,
  Sun,
  Trash2,
} from 'lucide-react';
import { useTheme } from '@/lib/theme';
import {
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeAuthBroadcast,
  subscribeClientSession,
} from '@/lib/auth/client-session';
import { clearAllWorkspaceClientData, clearGuestWorkspaceClientData } from '@/lib/workspace-store';
import { LanguageSwitcher } from '../language-switcher';
import { WorkspaceAccount } from './workspace-account';
import { WorkspaceMoreSheet } from './workspace-more-sheet';
import styles from './workspace-shell.module.css';

interface WorkspaceShellProps {
  children: React.ReactNode;
}

function WorkspaceSidebarContent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const t = useTranslations('common.workspace');
  const { theme, toggleTheme, mounted } = useTheme();
  const sessionUser = useSyncExternalStore(
    subscribeClientSession,
    getClientSessionSnapshot,
    getServerSessionSnapshot
  );
  useEffect(() => {
    if (sessionUser && !sessionUser.isAnonymous) {
      clearGuestWorkspaceClientData();
    }
  }, [sessionUser]);

  useEffect(() => {
    return subscribeAuthBroadcast((kind) => {
      clearAllWorkspaceClientData();
      if (kind === 'logout') {
        router.replace('/login');
        router.refresh();
      } else if (kind === 'guest-reset') {
        if (pathname === '/dashboard' && !searchParams.toString()) {
          window.location.reload();
        } else {
          router.replace('/dashboard');
          router.refresh();
        }
      }
    });
  }, [router, pathname, searchParams]);

  const tab = searchParams.get('tab');
  const onDashboard = pathname === '/dashboard';
  const isDocsActive = onDashboard && tab !== 'trash';
  const isTrashActive = onDashboard && tab === 'trash';
  const isTemplatesActive = pathname.startsWith('/dashboard/templates');
  const isTrackerActive = pathname.startsWith('/applications');
  const isIntegrationsActive = pathname.startsWith('/settings');

  return (
    <>
      <aside className={styles.sidebar} aria-label={t('label')}>
        <div className={styles.brandRow}>
          <Link href="/dashboard" className={styles.brandLink}>
            <span className={styles.brandMark}>E</span>
            <span className={styles.brandTextCol}>
              <span className={styles.brandName}>EzCV</span>
              <span className={styles.brandTag}>{t('label')}</span>
            </span>
          </Link>

          <Link
            href="/"
            className={styles.iconActionBtn}
            title={t('backToHome')}
            aria-label={t('backToHome')}
          >
            <Home size={14} />
          </Link>
        </div>

        <nav className={styles.navList}>
          <Link
            href="/dashboard"
            title={t('documents')}
            className={`${styles.navRow} ${isDocsActive ? styles.navRowActive : ''}`}
          >
            <FileText size={16} />
            <span className={styles.navLabel}>{t('documents')}</span>
          </Link>

          <Link
            href="/dashboard/templates"
            title={t('templates')}
            className={`${styles.navRow} ${isTemplatesActive ? styles.navRowActive : ''}`}
          >
            <LayoutTemplate size={16} />
            <span className={styles.navLabel}>{t('templates')}</span>
          </Link>

          <Link
            href="/applications"
            title={t('jobTracker')}
            className={`${styles.navRow} ${isTrackerActive ? styles.navRowActive : ''}`}
          >
            <Briefcase size={16} />
            <span className={styles.navLabel}>{t('jobTracker')}</span>
          </Link>
        </nav>

        <div className={styles.spacer} />

        <div className={styles.navList}>
          <Link
            href="/dashboard?tab=trash"
            title={t('trash')}
            className={`${styles.navRow} ${isTrashActive ? styles.navRowActive : ''}`}
          >
            <Trash2 size={16} />
            <span className={styles.navLabel}>{t('trash')}</span>
          </Link>

          <Link
            href="/settings/integrations"
            title={t('integrations')}
            className={`${styles.navRow} ${isIntegrationsActive ? styles.navRowActive : ''}`}
          >
            <Cpu size={16} />
            <span className={styles.navLabel}>{t('integrations')}</span>
          </Link>
        </div>

        <div className={styles.divider} />

        <div className={styles.prefsRow}>
          <div className={styles.prefsLangWrap}>
            <LanguageSwitcher
              placement="top"
              align="left"
              style={{ height: '28px', padding: '0 10px', fontSize: '11px' }}
            />
          </div>
          <button
            type="button"
            className={styles.iconActionBtn}
            onClick={toggleTheme}
            aria-label="Toggle theme"
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {mounted && theme === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
          </button>
        </div>

        <WorkspaceAccount />
      </aside>
    </>
  );
}

function WorkspaceMobileChrome() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const t = useTranslations('common.workspace');
  const { theme, toggleTheme, mounted } = useTheme();
  const [moreOpen, setMoreOpen] = useState(false);
  const closeMore = useCallback(() => setMoreOpen(false), []);

  const tab = searchParams.get('tab');
  const onDashboard = pathname === '/dashboard';
  const isDocsActive = onDashboard && tab !== 'trash';
  const isTemplatesActive = pathname.startsWith('/dashboard/templates');
  const isTrackerActive = pathname.startsWith('/applications');
  const isMoreActive = pathname.startsWith('/settings') || (onDashboard && tab === 'trash');

  return (
    <>
      <header className={styles.mobileTopBar}>
        <Link href="/dashboard" className={styles.brandLink}>
          <span className={styles.brandMark}>E</span>
          <span className={styles.brandName}>EzCV</span>
        </Link>
        <div className={styles.mobileTopActions}>
          <LanguageSwitcher style={{ height: '28px', padding: '0 8px', fontSize: '11px' }} />
          <button
            type="button"
            className={styles.iconActionBtn}
            onClick={toggleTheme}
            aria-label="Toggle theme"
          >
            {mounted && theme === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
          </button>
          <Link href="/" className={styles.iconActionBtn} title={t('backToHome')}>
            <Home size={14} />
          </Link>
        </div>
      </header>

      <nav className={styles.mobileTabBar} aria-label={t('label')}>
        <Link
          href="/dashboard"
          className={`${styles.mobileTab} ${isDocsActive ? styles.mobileTabActive : ''}`}
        >
          <FileText size={18} />
          <span>{t('documents')}</span>
        </Link>
        <Link
          href="/dashboard/templates"
          className={`${styles.mobileTab} ${isTemplatesActive ? styles.mobileTabActive : ''}`}
        >
          <LayoutTemplate size={18} />
          <span>{t('templates')}</span>
        </Link>
        <Link
          href="/applications"
          className={`${styles.mobileTab} ${isTrackerActive ? styles.mobileTabActive : ''}`}
        >
          <Briefcase size={18} />
          <span>{t('jobTracker')}</span>
        </Link>
        <button
          type="button"
          className={`${styles.mobileTab} ${isMoreActive || moreOpen ? styles.mobileTabActive : ''}`}
          onClick={() => setMoreOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
        >
          <MoreHorizontal size={18} />
          <span>{t('more')}</span>
        </button>
      </nav>

      <WorkspaceMoreSheet open={moreOpen} onClose={closeMore} />
    </>
  );
}

export function WorkspaceShell({ children }: WorkspaceShellProps) {
  return (
    <div className={styles.shell}>
      <Suspense fallback={null}>
        <WorkspaceSidebarContent />
      </Suspense>
      <div className={styles.main}>
        <Suspense fallback={null}>
          <WorkspaceMobileChrome />
        </Suspense>
        {children}
      </div>
    </div>
  );
}
