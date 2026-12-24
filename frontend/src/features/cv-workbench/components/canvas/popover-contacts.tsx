'use client';

import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { Select } from '@/components/select';
import { TextField } from '@/components/text-field';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './pdf-composite-popover.module.css';

/** The CV stores "not shown" as an empty string, which is no key for a list item. */
const NO_GENDER = 'unset';

export function ContactFields({ builder }: { builder: UseCvBuilderReturn }) {
  const t = useTranslations('workbench.canvas');
  const tBasics = useTranslations('workbench.basics');
  const { personalInfo, profiles = [] } = builder.cv.content;
  const update = (field: string) => (value: string) => builder.updatePersonalInfo(field, value);

  return (
    <>
      <div className={styles.pair}>
        <TextField label={t('email')} type="email" value={personalInfo.email} onChange={update('email')} />
        <TextField label={t('phone')} type="tel" value={personalInfo.phone ?? ''} onChange={update('phone')} />
        <TextField label={t('location')} value={personalInfo.location ?? ''} onChange={update('location')} />
        <TextField label={t('website')} type="url" value={personalInfo.website ?? ''} onChange={update('website')} />
        <TextField
          label={tBasics('dateOfBirth')}
          placeholder={tBasics('dateOfBirthPlaceholder')}
          value={personalInfo.dateOfBirth ?? ''}
          onChange={update('dateOfBirth')}
        />
        <Select
          label={tBasics('gender')}
          placeholder={tBasics('genderUnset')}
          selectedKey={personalInfo.gender || NO_GENDER}
          onSelectionChange={(key) => update('gender')(key === NO_GENDER ? '' : key)}
          items={[
            { id: NO_GENDER, label: tBasics('genderUnset') },
            { id: 'male', label: tBasics('genderMale') },
            { id: 'female', label: tBasics('genderFemale') },
            { id: 'other', label: tBasics('genderOther') },
          ]}
        />
      </div>

      <div className={styles.rowHeader}>
        <span className={styles.groupLabel}>{t('socialProfiles', { count: profiles.length })}</span>
        <Button size="s" variant="tonal" icon={<Plus />} onPress={() => builder.addProfile('GitHub')}>
          {t('add')}
        </Button>
      </div>

      {profiles.map((profile) => (
        <div key={profile.id} className={styles.profile}>
          <div className={styles.profileTop}>
            <TextField
              className={styles.grow}
              label={t('networkPlaceholder')}
              value={profile.network}
              onChange={(network) => builder.updateProfile(profile.id, { network })}
            />
            <IconButton
              aria-label={`${t(profile.hidden ? 'show' : 'hide')} ${profile.network}`}
              onPress={() => builder.toggleProfileVisibility(profile.id)}
            >
              {profile.hidden ? <EyeOff /> : <Eye />}
            </IconButton>
            <IconButton
              aria-label={`${t('delete')} ${profile.network}`}
              onPress={() => builder.removeProfile(profile.id)}
            >
              <Trash2 />
            </IconButton>
          </div>
          <div className={styles.pair}>
            <TextField
              label={t('handlePlaceholder')}
              value={profile.username ?? ''}
              onChange={(username) => builder.updateProfile(profile.id, { username })}
            />
            <TextField
              label={t('urlPlaceholder')}
              type="url"
              value={profile.url}
              onChange={(url) => builder.updateProfile(profile.id, { url })}
            />
          </div>
        </div>
      ))}
    </>
  );
}
