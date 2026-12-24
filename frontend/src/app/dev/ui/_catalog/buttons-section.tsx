'use client';

import { useState } from 'react';
import { Download, Plus, Star, Trash2 } from 'lucide-react';

import { Button, type ButtonSize, type ButtonVariant } from '@/components/button';
import { Fab, type FabSize } from '@/components/fab';
import {
  IconButton,
  ToggleIconButton,
  type IconButtonSize,
  type IconButtonVariant,
} from '@/components/icon-button';
import { LanguageSwitcher } from '@/components/language-switcher';
import { LinkButton } from '@/components/link-button';
import { NativeButton } from '@/components/native-button';
import { NativeIconButton } from '@/components/native-icon-button';

import { CatalogSection } from './catalog-section';
import styles from './catalog.module.css';

const VARIANTS: ButtonVariant[] = ['filled', 'tonal', 'outlined', 'text', 'elevated'];
const ICON_VARIANTS: IconButtonVariant[] = ['standard', 'filled', 'tonal', 'outlined'];
const SIZES: Array<ButtonSize & IconButtonSize> = ['s', 'm', 'l'];
const FAB_SIZES: FabSize[] = ['m', 'l'];

const LONG_VIETNAMESE = 'Tải xuống bản CV tiếng Việt đã chỉnh sửa gần nhất của bạn';

/** Counts presses, and loads for three seconds after each: a second press must not count. */
function SubmitDemo() {
  const [presses, setPresses] = useState(0);
  const [isLoading, setLoading] = useState(false);

  return (
    <div className={styles.row}>
      <Button
        isLoading={isLoading}
        onPress={() => {
          setPresses((count) => count + 1);
          setLoading(true);
          setTimeout(() => setLoading(false), 3000);
        }}
      >
        Submit once
      </Button>
      <output>Presses: {presses}</output>
    </div>
  );
}

export function ButtonsSection() {
  return (
    <CatalogSection id="buttons" title="Buttons">
      <h3 className={styles.groupTitle}>Button: default, icon, disabled, loading</h3>
      {VARIANTS.map((variant) =>
        SIZES.map((size) => (
          <div key={`${variant} ${size}`} className={styles.row}>
            <Button variant={variant} size={size}>
              {variant} {size}
            </Button>
            <Button variant={variant} size={size} icon={<Download />}>
              With icon
            </Button>
            <Button variant={variant} size={size} isDisabled>
              Disabled
            </Button>
            <Button variant={variant} size={size} isLoading>
              Loading
            </Button>
          </div>
        )),
      )}
      <SubmitDemo />

      <h3 className={styles.groupTitle}>LinkButton</h3>
      {SIZES.map((size) => (
        <div key={size} className={styles.row}>
          {VARIANTS.map((variant) => (
            <LinkButton key={variant} href="#buttons" variant={variant} size={size} icon={<Download />}>
              {variant} {size}
            </LinkButton>
          ))}
        </div>
      ))}

      <h3 className={styles.groupTitle}>NativeButton: default, disabled, loading</h3>
      {VARIANTS.map((variant) => (
        <div key={variant} className={styles.row}>
          {SIZES.map((size) => (
            <NativeButton key={size} variant={variant} size={size} icon={<Download />}>
              {variant} {size}
            </NativeButton>
          ))}
          <NativeButton variant={variant} disabled>
            Disabled
          </NativeButton>
          <NativeButton variant={variant} isLoading>
            Loading
          </NativeButton>
        </div>
      ))}

      <h3 className={styles.groupTitle}>IconButton: default, disabled, loading</h3>
      {ICON_VARIANTS.map((variant) => (
        <div key={variant} className={styles.row}>
          {SIZES.map((size) => (
            <IconButton key={size} variant={variant} size={size} aria-label={`Delete, ${variant} ${size}`}>
              <Trash2 />
            </IconButton>
          ))}
          {SIZES.map((size) => (
            <IconButton
              key={size}
              variant={variant}
              size={size}
              aria-label={`Delete, ${variant} ${size}, disabled`}
              isDisabled
            >
              <Trash2 />
            </IconButton>
          ))}
          <IconButton variant={variant} aria-label={`Delete, ${variant}, loading`} isLoading>
            <Trash2 />
          </IconButton>
        </div>
      ))}

      <h3 className={styles.groupTitle}>NativeIconButton</h3>
      {ICON_VARIANTS.map((variant) => (
        <div key={variant} className={styles.row}>
          {SIZES.map((size) => (
            <NativeIconButton key={size} variant={variant} size={size} aria-label={`Delete, native ${variant} ${size}`}>
              <Trash2 />
            </NativeIconButton>
          ))}
        </div>
      ))}

      <h3 className={styles.groupTitle}>LanguageSwitcher</h3>
      <div className={styles.row}>
        <LanguageSwitcher align="left" />
      </div>

      <h3 className={styles.groupTitle}>ToggleIconButton: off, on, disabled off, disabled on</h3>
      {ICON_VARIANTS.map((variant) => (
        <div key={variant} className={styles.row}>
          {SIZES.map((size) => (
            <ToggleIconButton key={size} variant={variant} size={size} aria-label={`Favourite, ${variant} ${size}`}>
              <Star />
            </ToggleIconButton>
          ))}
          {SIZES.map((size) => (
            <ToggleIconButton
              key={size}
              variant={variant}
              size={size}
              aria-label={`Favourite, ${variant} ${size}, on`}
              defaultSelected
            >
              <Star />
            </ToggleIconButton>
          ))}
          <ToggleIconButton variant={variant} aria-label={`Favourite, ${variant}, disabled`} isDisabled>
            <Star />
          </ToggleIconButton>
          <ToggleIconButton
            variant={variant}
            aria-label={`Favourite, ${variant}, on, disabled`}
            isDisabled
            defaultSelected
          >
            <Star />
          </ToggleIconButton>
        </div>
      ))}

      <h3 className={styles.groupTitle}>Fab: regular, extended, disabled</h3>
      {FAB_SIZES.map((size) => (
        <div key={size} className={styles.row}>
          <Fab size={size} icon={<Plus />} aria-label={`Create, ${size}`} />
          <Fab size={size} icon={<Plus />} label="Create new CV" />
          <Fab size={size} variant="filled" icon={<Plus />} label="Filled" />
          <Fab size={size} icon={<Plus />} label="Disabled" isDisabled />
        </div>
      ))}

      <h3 className={styles.groupTitle}>Long labels in 280px</h3>
      <div className={styles.narrow}>
        <Button icon={<Download />} lang="vi">
          {LONG_VIETNAMESE}
        </Button>
        <LinkButton href="#buttons" variant="tonal" icon={<Download />} lang="vi">
          {LONG_VIETNAMESE}
        </LinkButton>
        <Fab icon={<Download />} label={LONG_VIETNAMESE} />
        <Button variant="outlined" lang="ja">
          履歴書をダウンロードする
        </Button>
        <Button variant="elevated" size="l" lang="ko">
          이력서 다운로드하기
        </Button>
      </div>
    </CatalogSection>
  );
}
