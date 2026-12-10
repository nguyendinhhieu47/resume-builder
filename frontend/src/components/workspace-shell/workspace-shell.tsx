'use client';

import React, { Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Briefcase,
  Cpu,
  Eraser,
  FileText,
  Home,
  LayoutTemplate,
  LogOut,
  Moon,
  Shield,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { useTheme } from '@/lib/theme';
import {
  broadcastAuthEvent,
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeAuthBroadcast,
  subscribeClientSession,
} from '@/lib/auth/client-session';
import {
  clearAllWorkspaceClientData,
  clearGuestWorkspaceClientData,
  isSharedPcMode,
  setSharedPcMode,
} from '@/lib/workspace-store';
import { LanguageSwitcher } from '../language-switcher';
import styles from './workspace-shell.module.css';

interface WorkspaceShellProps {
  children: React.ReactNode;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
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
  const [sharedPc, setSharedPc] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setSharedPc(isSharedPcMode());
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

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

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors and clear client session view cleanly
    }
    clearAllWorkspaceClientData();
    broadcastAuthEvent('logout');
    router.push('/');
    router.refresh();
  };

  const handleToggleSharedPc = () => {
    const next = !sharedPc;
    setSharedPcMode(next);
    setSharedPc(next);
  };

  const handleClearGuestSession = async () => {
    if (typeof window !== 'undefined' && !window.confirm(t('clearGuestConfirm'))) {
      return;
    }
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local guest state even when offline
    }
    clearAllWorkspaceClientData();
    broadcastAuthEvent('guest-reset');
    if (pathname === '/dashboard' && !searchParams.toString()) {
      window.location.reload();
    } else {
      router.replace('/dashboard');
      router.refresh();
    }
  };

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

        {sessionUser && !sessionUser.isAnonymous ? (
          <div className={styles.accountBox}>
            <span className={styles.avatar}>{getInitials(sessionUser.name)}</span>
            <div className={styles.accountMeta}>
              <span className={styles.accountName}>{sessionUser.name}</span>
              <span className={styles.accountSub}>@{sessionUser.username || 'user'}</span>
            </div>
            <button
              type="button"
              className={styles.iconActionBtn}
              onClick={() => void handleLogout()}
              title={t('signOut')}
              aria-label={t('signOut')}
            >
              <LogOut size={13} />
            </button>
          </div>
        ) : (
          <div>
            <Link
              href={sessionUser?.isAnonymous ? '/register' : '/login'}
              className={styles.accountBox}
            >
              <span className={styles.avatar}>
                <User size={14} />
              </span>
              <div className={styles.accountMeta}>
                <span className={styles.accountName}>{t('guestMode')}</span>
                <span className={styles.accountSub}>
                  {sharedPc
                    ? t('sharedPcActiveHint')
                    : sessionUser?.isAnonymous
                      ? t('saveGuestAccount')
                      : t('signInToSync')}
                </span>
              </div>
            </Link>
            <div className={styles.guestSafetyRow}>
              <button
                type="button"
                className={`${styles.guestSafetyBtn} ${sharedPc ? styles.guestSafetyBtnActive : ''}`}
                onClick={handleToggleSharedPc}
                title={t('sharedPcActiveHint')}
                aria-pressed={sharedPc}
              >
                <Shield size={12} />
                <span>{t('sharedPcMode')}</span>
              </button>
              <button
                type="button"
                className={styles.guestSafetyBtn}
                onClick={() => void handleClearGuestSession()}
                title={t('clearGuestSession')}
              >
                <Eraser size={12} />
                <span>{t('clearGuestSession')}</span>
              </button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}

function WorkspaceMobileChrome() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const t = useTranslations('common.workspace');
  const { theme, toggleTheme, mounted } = useTheme();

  const tab = searchParams.get('tab');
  const onDashboard = pathname === '/dashboard';
  const isDocsActive = onDashboard && tab !== 'trash';
  const isTemplatesActive = pathname.startsWith('/dashboard/templates');
  const isTrackerActive = pathname.startsWith('/applications');
  const isIntegrationsActive = pathname.startsWith('/settings');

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
        <Link
          href="/settings/integrations"
          className={`${styles.mobileTab} ${isIntegrationsActive ? styles.mobileTabActive : ''}`}
        >
          <Cpu size={18} />
          <span>MCP</span>
        </Link>
      </nav>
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
