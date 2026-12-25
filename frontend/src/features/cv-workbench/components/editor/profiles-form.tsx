'use client';

import { memo, useId, useMemo, useRef } from 'react';
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { IconButton } from '@/components/icon-button';
import { Tooltip } from '@/components/tooltip';
import { cx } from '@/lib/cx';
import type { ProfileEntry } from '@/contracts/cv.contract';
import { getIndustryPreset } from '@/lib/resume-presets';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { FormField, useLatestCallback } from './form-field';
import { FormGrid, wideField } from './form-grid';
import { useEntryRemoval } from './use-entry-removal';
import { useFocusAfter } from './use-focus-after';
import styles from './profiles-form.module.css';

const NETWORKS = [
  'LinkedIn',
  'Portfolio',
  'Behance',
  'Dribbble',
  'Google Scholar',
  'ORCID',
  'ResearchGate',
  'Substack',
  'Medium',
  'GitHub',
  'GitLab',
  'Figma',
  'YouTube',
  'X / Twitter',
  'Instagram',
  'TikTok',
  'Kaggle',
  'Stack Overflow',
  'ArtStation',
];

interface LinksProps {
  profiles: readonly ProfileEntry[];
  industry: Parameters<typeof getIndustryPreset>[0];
  addProfile: UseCvBuilderReturn['addProfile'];
  updateProfile: UseCvBuilderReturn['updateProfile'];
  toggleVisibility: UseCvBuilderReturn['toggleProfileVisibility'];
  onRemove: (id: string, title: string) => void;
}

const NO_PROFILES: readonly ProfileEntry[] = [];

/** The links to profiles elsewhere. Part of the basics, so they have no cards of their own there. */
export function ProfilesForm({ builder }: { builder: UseCvBuilderReturn }) {
  const removeEntry = useEntryRemoval(builder);
  const { cv } = builder;

  return (
    <Links
      profiles={cv.content.profiles ?? NO_PROFILES}
      industry={cv.designConfig?.industry}
      addProfile={builder.addProfile}
      updateProfile={builder.updateProfile}
      toggleVisibility={builder.toggleProfileVisibility}
      onRemove={useLatestCallback((id: string, title: string) => {
        removeEntry('profiles', id, title);
      })}
    />
  );
}

/** Memoized: the links stay as they are while someone types in the other fields of the basics. */
const Links = memo(function Links({
  profiles,
  industry,
  addProfile,
  updateProfile,
  toggleVisibility,
  onRemove,
}: LinksProps) {
  const t = useTranslations('workbench.profiles');
  const tSections = useTranslations('workbench.sections');
  const titleId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const focusAfter = useFocusAfter(profiles);

  // What people of this industry use comes first.
  const { suggestedNetworks } = getIndustryPreset(industry);
  const networks = useMemo(() => [...new Set([...suggestedNetworks, ...NETWORKS])], [suggestedNetworks]);
  const used = new Set(profiles.map(({ network }) => network.toLowerCase()));
  const quickAdd = suggestedNetworks.filter((network) => !used.has(network.toLowerCase())).slice(0, 5);

  const add = (network?: string) => {
    focusAfter(() => listRef.current?.querySelector<HTMLElement>(':scope > li:last-child input'));
    addProfile(network);
  };

  const remove = (id: string, title: string) => {
    focusAfter(() => addRef.current);
    onRemove(id, title);
  };

  return (
    <>
      <div className={styles.header}>
        <h3 id={titleId} className={styles.title}>
          {tSections('profiles')}
        </h3>
        {profiles.length > 0 ? <Badge status="neutral">{profiles.length}</Badge> : null}
      </div>
      <p className={styles.note}>{profiles.length > 0 ? tSections('profilesDesc') : t('emptyProfiles')}</p>

      {profiles.length > 0 ? (
        <ul ref={listRef} className={styles.list} aria-labelledby={titleId}>
          {profiles.map(({ id, network, username, url, hidden }) => {
            const title = network.trim() || t('networkDefault');
            const hideLabel = tSections(hidden ? 'show' : 'hide');
            return (
              <li key={id} className={cx(styles.profile, hidden && styles.hidden)}>
                <div className={styles.profileHeader}>
                  <p className={styles.profileTitle}>
                    {title}
                    {username ? <span className={styles.username}> · @{username.replace(/^@/, '')}</span> : null}
                    {hidden ? (
                      <Badge status="neutral" className={styles.hiddenBadge}>
                        {tSections('drillHidden')}
                      </Badge>
                    ) : null}
                  </p>
                  <Tooltip content={hideLabel}>
                    <IconButton
                      aria-label={`${hideLabel}: ${title}`}
                      onPress={() => toggleVisibility(id)}
                    >
                      {hidden ? <EyeOff /> : <Eye />}
                    </IconButton>
                  </Tooltip>
                  <Tooltip content={tSections('remove')}>
                    <IconButton aria-label={`${tSections('remove')}: ${title}`} onPress={() => remove(id, title)}>
                      <Trash2 />
                    </IconButton>
                  </Tooltip>
                </div>
                <FormGrid>
                  <FormField
                    label={t('network')}
                    placeholder={t('networkPlaceholder')}
                    suggestions={networks}
                    value={network}
                    onChange={(next) => updateProfile(id, { network: next })}
                  />
                  <FormField
                    label={t('username')}
                    placeholder={t('usernamePlaceholder')}
                    value={username ?? ''}
                    onChange={(next) => updateProfile(id, { username: next })}
                  />
                  <FormField
                    className={wideField}
                    type="url"
                    label={t('url')}
                    placeholder={t('urlPlaceholder')}
                    value={url}
                    onChange={(next) => updateProfile(id, { url: next })}
                  />
                </FormGrid>
              </li>
            );
          })}
        </ul>
      ) : null}

      <Button ref={addRef} variant="text" icon={<Plus />} onPress={() => add()}>
        {tSections('addProfile')}
      </Button>
      {quickAdd.length > 0 ? (
        <div role="group" aria-label={t('quickAdd')} className={styles.quickAdd}>
          {quickAdd.map((network) => (
            <Chip key={network} variant="suggestion" icon={<Plus />} onPress={() => add(network)}>
              {network}
            </Chip>
          ))}
        </div>
      ) : null}
    </>
  );
});
