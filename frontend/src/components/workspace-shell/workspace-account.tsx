'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Eraser, LogOut, Shield, User } from 'lucide-react';
import {
  broadcastAuthEvent,
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeClientSession,
} from '@/lib/auth/client-session';
import {
  clearAllWorkspaceClientData,
  isSharedPcMode,
  setSharedPcMode,
} from '@/lib/workspace-store';
import styles from './workspace-shell.module.css';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface WorkspaceAccountProps {
  /** Called after any action that navigates away, so a containing sheet can close. */
  onNavigate?: () => void;
}

/**
 * Account box shown at the bottom of the workspace sidebar and inside the mobile "more" sheet:
 * the signed-in user with sign out, or guest mode with the shared-PC and clear-session controls.
 */
export function WorkspaceAccount({ onNavigate }: WorkspaceAccountProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const t = useTranslations('common.workspace');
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

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors and clear client session view cleanly
    }
    clearAllWorkspaceClientData();
    broadcastAuthEvent('logout');
    onNavigate?.();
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
    onNavigate?.();
    if (pathname === '/dashboard' && !searchParams.toString()) {
      window.location.reload();
    } else {
      router.replace('/dashboard');
      router.refresh();
    }
  };

  if (sessionUser && !sessionUser.isAnonymous) {
    return (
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
    );
  }

  return (
    <div>
      <Link
        href={sessionUser?.isAnonymous ? '/register' : '/login'}
        className={styles.accountBox}
        onClick={onNavigate}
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
  );
}
