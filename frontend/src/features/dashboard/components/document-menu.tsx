'use client';

import { useState } from 'react';
import {
  Copy,
  Download,
  EllipsisVertical,
  ExternalLink,
  Globe,
  Link2,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { IconButton } from '@/components/icon-button';
import { MenuButton, type MenuEntry } from '@/components/menu';
import { snackbars } from '@/components/snackbar';
import { downloadStoredDocumentPdf } from '@/lib/pdf-engine/pdf-thumbnail';
import { withWholeContent, type StoredDocumentRecord } from '@/lib/workspace-store';

import { useNotify } from '../hooks/use-notify';
import { editorHref, publicPath } from '../lib/document-links';
import type { DocumentActions } from './document-actions';
import styles from './document-parts.module.css';

interface DocumentMenuProps {
  doc: StoredDocumentRecord;
  /** Turns off what changes the document. */
  isBusy: boolean;
  actions: DocumentActions;
}

/** Everything that can be done with a document that is not in the trash. */
export function DocumentMenu({ doc, isBusy, actions }: DocumentMenuProps) {
  const t = useTranslations('workspace.dashboard');
  const locale = useLocale();
  const notify = useNotify();
  const [isDownloading, setDownloading] = useState(false);
  const path = publicPath(doc, actions.username);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      notify(t('linkCopied'));
    } catch {
      notify(t('linkCopyFailed'));
    }
  };

  const downloadPdf = async () => {
    setDownloading(true);
    const pending = notify(t('pdfPending'));
    try {
      await downloadStoredDocumentPdf(withWholeContent(doc), locale);
    } catch {
      notify(t('pdfFailed'));
    } finally {
      snackbars.close(pending);
      setDownloading(false);
    }
  };

  const publicItems: MenuEntry[] = [
    { id: 'copy-link', label: t('copyShareLink'), icon: <Link2 />, onAction: () => void copyLink() },
    {
      id: 'open-public',
      label: t('openPublicView'),
      icon: <Globe />,
      onAction: () => window.open(path, '_blank', 'noopener,noreferrer'),
    },
  ];

  const items: MenuEntry[] = [
    { id: 'open', label: t('openEditor'), icon: <ExternalLink />, href: editorHref(doc) },
    { kind: 'divider', id: 'divider-share' },
    {
      id: 'share',
      label: t('shareTitle'),
      icon: <Share2 />,
      onAction: () => actions.onShare(doc),
      isDisabled: isBusy,
    },
    ...(doc.isPublic ? publicItems : []),
    {
      id: 'download',
      label: t('downloadPdf'),
      icon: <Download />,
      onAction: () => void downloadPdf(),
      isDisabled: isDownloading,
    },
    { kind: 'divider', id: 'divider-edit' },
    {
      id: 'rename',
      label: t('rename'),
      icon: <Pencil />,
      onAction: () => actions.onRename(doc),
      isDisabled: isBusy,
    },
    {
      id: 'duplicate',
      label: t('duplicate'),
      icon: <Copy />,
      onAction: () => actions.onDuplicate(doc.id),
      isDisabled: isBusy,
    },
    { kind: 'divider', id: 'divider-trash' },
    {
      id: 'trash',
      label: t('deleteTitle'),
      icon: <Trash2 />,
      onAction: () => actions.onTrash(doc.id),
      isDanger: true,
      isDisabled: isBusy,
    },
  ];

  const label = t('moreActions', { title: doc.title });

  return (
    <MenuButton
      aria-label={label}
      placement="bottom end"
      items={items}
      trigger={
        <IconButton aria-label={label} className={styles.menuButton}>
          <EllipsisVertical />
        </IconButton>
      }
    />
  );
}
