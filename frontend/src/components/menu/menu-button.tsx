'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { Header } from 'react-aria-components/Header';
import { Menu, MenuItem, MenuSection, MenuTrigger } from 'react-aria-components/Menu';
import { Popover, type PopoverProps } from 'react-aria-components/Popover';
import { Separator } from 'react-aria-components/Separator';
import { Text } from 'react-aria-components/Text';

import popoverStyles from '@/components/popover/popover.module.css';
import { cx } from '@/lib/cx';

import styles from './menu.module.css';

export type MenuEntry =
  | {
      kind?: 'action';
      id: string;
      label: string;
      icon?: ReactNode;
      description?: string;
      /** Makes the item a link. */
      href?: string;
      onAction?: () => void;
      /** Destructive: give it an icon too, so colour is not the only sign. */
      isDanger?: boolean;
      isDisabled?: boolean;
    }
  | { kind: 'divider'; id: string }
  | {
      kind: 'radio-group';
      id: string;
      label: string;
      value: string;
      options: Array<{ id: string; label: string }>;
      onChange: (value: string) => void;
    };

export interface MenuButtonProps {
  /** The button that opens it: a Button or IconButton (any React Aria button), with its own name. */
  trigger: ReactNode;
  /** Names the menu. */
  'aria-label': string;
  items: MenuEntry[];
  placement?: PopoverProps['placement'];
}

/** A button that opens a menu. */
export function MenuButton({ trigger, 'aria-label': ariaLabel, items, placement }: MenuButtonProps) {
  return (
    <MenuTrigger>
      {trigger}
      <Popover placement={placement} className={cx(popoverStyles.surface, styles.popover)}>
        {/* MenuTrigger labels the menu by the button; emptying that lets aria-label name it. */}
        <Menu aria-label={ariaLabel} aria-labelledby="" className={styles.menu}>{items.map(renderEntry)}</Menu>
      </Popover>
    </MenuTrigger>
  );
}

function renderEntry(entry: MenuEntry) {
  if (entry.kind === 'divider') return <Separator key={entry.id} className={styles.divider} />;

  if (entry.kind === 'radio-group') {
    // Option ids are only unique within their group; menu keys must be unique in the whole menu.
    const key = (value: string) => `${entry.id}:${value}`;

    return (
      <MenuSection
        key={entry.id}
        id={entry.id}
        className={styles.group}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[key(entry.value)]}
        onSelectionChange={(keys) => {
          const chosen = entry.options.find((option) => keys !== 'all' && keys.has(key(option.id)));
          if (chosen) entry.onChange(chosen.id);
        }}
      >
        <Header className={styles.groupLabel}>{entry.label}</Header>
        {entry.options.map((option) => (
          <MenuItem key={option.id} id={key(option.id)} textValue={option.label} className={styles.item}>
            <Check className={styles.check} aria-hidden="true" />
            <span className={styles.text}>{option.label}</span>
          </MenuItem>
        ))}
      </MenuSection>
    );
  }

  return (
    <MenuItem
      key={entry.id}
      id={entry.id}
      textValue={entry.label}
      href={entry.href}
      onAction={entry.onAction}
      isDisabled={entry.isDisabled}
      className={styles.item}
      // An anchor made by next/link, so that the app navigates without reloading.
      render={(props) => ('href' in props ? <Link {...props} href={props.href as string} /> : <div {...props} />)}
      {...(entry.isDanger ? { 'data-danger': true } : null)}
    >
      {entry.icon ? (
        <span className={styles.icon} aria-hidden="true">
          {entry.icon}
        </span>
      ) : null}
      <span className={styles.text}>
        <Text slot="label">{entry.label}</Text>
        {entry.description ? (
          <Text slot="description" className={styles.description}>
            {entry.description}
          </Text>
        ) : null}
      </span>
    </MenuItem>
  );
}
