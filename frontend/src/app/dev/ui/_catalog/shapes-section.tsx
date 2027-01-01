'use client';

import { UserRound } from 'lucide-react';

import { Avatar, type AvatarTone } from '@/components/avatar';
import { LogoMark } from '@/components/logo-mark';
import { SHAPE_NAMES, Shape } from '@/components/shape';

import { CatalogSection } from './catalog-section';
import styles from './catalog.module.css';

const SHAPE_SIZES = [40, 72, 120];
const LOGO_SIZES = [16, 24, 32, 72];
const AVATAR_SIZES = [32, 40, 56, 72];
const TONES: AvatarTone[] = ['primary', 'secondary', 'tertiary'];
const NAMES = ['Nguyễn Đình Hiếu', 'đoàn', '山田 太郎', '김민수', 'Ánh'];

export function ShapesSection() {
  return (
    <>
      <CatalogSection id="shapes" title="Shapes">
        {SHAPE_SIZES.map((size) => (
          <div key={size} className={styles.row}>
            {SHAPE_NAMES.map((name) => (
              <Shape key={name} name={name} size={size} className={styles.shapeFill}>
                <UserRound aria-hidden="true" />
              </Shape>
            ))}
          </div>
        ))}
        <p>{SHAPE_NAMES.join(', ')}</p>
      </CatalogSection>

      <CatalogSection id="logo-mark" title="Logo mark">
        <div className={styles.row}>
          {LOGO_SIZES.map((size) => (
            <LogoMark key={size} size={size} />
          ))}
        </div>
      </CatalogSection>

      <CatalogSection id="avatars" title="Avatars">
        {TONES.map((tone) => (
          <div key={tone} className={styles.row}>
            {NAMES.map((name) => (
              <Avatar key={name} name={name} tone={tone} />
            ))}
          </div>
        ))}
        <div className={styles.row}>
          {AVATAR_SIZES.map((size) => (
            <Avatar key={size} name="Tuấn Anh" size={size} shape="clover" />
          ))}
        </div>
        <div className={styles.row}>
          {SHAPE_NAMES.map((shape) => (
            <Avatar key={shape} name={`Lê Mai, ${shape}`} shape={shape} size={56} tone="tertiary" />
          ))}
        </div>
        <div className={styles.row}>
          <Avatar name="With a picture" src="/samples/avatar-does-not-exist.png" size={56} />
          <span>A broken picture falls back to initials.</span>
          <Avatar name="Picture" src="/globe.svg" size={56} shape="cookie" tone="secondary" />
        </div>
      </CatalogSection>
    </>
  );
}
