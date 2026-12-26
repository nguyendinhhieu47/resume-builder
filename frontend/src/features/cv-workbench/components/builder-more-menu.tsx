'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import dynamic from 'next/dynamic';
import { Briefcase, EllipsisVertical, Flower2, Languages, Plug, Upload } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { IconButton } from '@/components/icon-button';
import { MenuButton, type MenuEntry } from '@/components/menu';
import { snackbars } from '@/components/snackbar';
import type { IndustryPresetId } from '@/contracts/cv.contract';
import { LOCALE_META, SUPPORTED_LOCALES, type AppLocale } from '@/i18n/locales';
import { useChangeLocale } from '@/i18n/use-change-locale';
import { mascotMemory, useMascotMemory } from '@/lib/mascot/use-mascot-memory';
import { INDUSTRY_PRESET_IDS, getIndustryCopy } from '@/lib/resume-presets';

import type { UseCvBuilderReturn } from '../hooks/use-cv-builder';
import { parseImportedJsonToCv } from '../lib/export-utils';

const ConnectAgentDialog = dynamic(
  () => import('@/features/agent-integrations').then((m) => m.ConnectAgentDialog),
  { ssr: false },
);

interface BuilderMoreMenuProps {
  builder: UseCvBuilderReturn;
  /** What the bar has no room for; shown first. */
  overflow: MenuEntry[];
}

/** The ⋯ menu: industry, language, JSON import and connecting an agent. */
export function BuilderMoreMenu({ builder, overflow }: BuilderMoreMenuProps) {
  const { cv, setIndustryPreset, importCvData, documentId, ensurePersistedDocument } = builder;
  const t = useTranslations('workbench.toolbar');
  const tSections = useTranslations('workbench.sections');
  const tGuide = useTranslations('workbench.guide');
  const uiLocale = useLocale();
  const { isHidden } = useMascotMemory();
  const { locale, changeLocale } = useChangeLocale();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isConnectOpen, setConnectOpen] = useState(false);

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // The same file can be chosen again.
    if (!file) return;
    let text = t('importedToast');
    try {
      importCvData(parseImportedJsonToCv(await file.text(), cv));
    } catch {
      text = t('importErrorToast');
    }
    snackbars.add({ text, closeLabel: t('close') });
  };

  const items: MenuEntry[] = [
    ...overflow,
    {
      kind: 'radio-group',
      id: 'industry',
      label: tSections('industryLabel'),
      icon: <Briefcase />,
      isSubmenu: true,
      value: cv.designConfig?.industry || 'general',
      options: INDUSTRY_PRESET_IDS.map((id) => ({ id, label: getIndustryCopy(id, uiLocale).shortLabel })),
      onChange: (id) => setIndustryPreset(id as IndustryPresetId),
    },
    {
      kind: 'radio-group',
      id: 'language',
      label: t('language'),
      icon: <Languages />,
      isSubmenu: true,
      value: locale,
      options: SUPPORTED_LOCALES.map((code) => ({ id: code, label: LOCALE_META[code].nativeLabel })),
      onChange: (code) => changeLocale(code as AppLocale),
    },
    { kind: 'divider', id: 'divider-tools' },
    ...(isHidden
      ? [
          {
            id: 'recall-mascot',
            label: tGuide('recall'),
            icon: <Flower2 />,
            onAction: () => mascotMemory.update({ isHidden: false }),
          },
        ]
      : []),
    { id: 'import', label: t('import'), icon: <Upload />, onAction: () => fileInputRef.current?.click() },
    { id: 'connect', label: t('connectAgent'), icon: <Plug />, onAction: () => setConnectOpen(true) },
  ];

  return (
    <>
      <MenuButton
        aria-label={t('moreOptions')}
        placement="bottom end"
        items={items}
        trigger={
          <IconButton id="toolbar-more-btn" aria-label={t('moreOptions')}>
            <EllipsisVertical />
          </IconButton>
        }
      />
      <input ref={fileInputRef} type="file" accept=".json,application/json" hidden onChange={importFile} />
      {isConnectOpen ? (
        <ConnectAgentDialog
          open={isConnectOpen}
          onClose={() => setConnectOpen(false)}
          documentId={documentId}
          ensureDocumentId={ensurePersistedDocument}
        />
      ) : null}
    </>
  );
}
