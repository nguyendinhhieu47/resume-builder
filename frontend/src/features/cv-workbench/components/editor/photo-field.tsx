'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { CircleAlert, ImagePlus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import type { DesignConfig } from '@/contracts/cv.contract';

import { AvatarUploadError, compressAvatarFile } from '../../lib/avatar-utils';
import styles from './photo-field.module.css';

interface PhotoFieldProps {
  /** A data URL; empty when there is none. */
  photo: string;
  /** Shown as the CV shows it. */
  shape: DesignConfig['avatarShape'];
  onChange: (photo: string) => void;
}

const ERRORS = {
  unsupportedType: 'avatarErrorType',
  tooLarge: 'avatarErrorSize',
  decodeFailed: 'avatarErrorDecode',
} as const;

export function PhotoField({ photo, shape = 'circle', onChange }: PhotoFieldProps) {
  const t = useTranslations('workbench.basics');
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<keyof typeof ERRORS | null>(null);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // So that the same file can be chosen again.
    event.target.value = '';
    if (!file) return;
    setError(null);
    try {
      onChange(await compressAvatarFile(file, 256));
    } catch (reason) {
      setError(reason instanceof AvatarUploadError ? reason.code : 'decodeFailed');
    }
  };

  return (
    <div role="group" aria-label={t('avatarLabel')} className={styles.field}>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={handleFile} />
      <span className={styles.photo} data-shape={photo ? shape : 'circle'} data-empty={photo ? undefined : ''}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- a data URL
          <img src={photo} alt="" />
        ) : (
          <ImagePlus aria-hidden="true" />
        )}
      </span>
      <div className={styles.text}>
        <p className={styles.label}>{t('avatarLabel')}</p>
        <p className={styles.note}>{t('avatarAtsNote')}</p>
        <div className={styles.actions}>
          <Button variant="tonal" size="s" onPress={() => inputRef.current?.click()}>
            {t(photo ? 'avatarChange' : 'avatarUpload')}
          </Button>
          {photo ? (
            <Button variant="text" size="s" icon={<Trash2 />} onPress={() => onChange('')}>
              {t('avatarRemove')}
            </Button>
          ) : null}
        </div>
        <p role="alert" className={styles.error}>
          {error ? (
            <>
              <CircleAlert aria-hidden="true" />
              {t(ERRORS[error])}
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}
