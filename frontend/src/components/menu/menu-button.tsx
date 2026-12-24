'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Check, ChevronRight } from 'lucide-react';
import { Header } from 'react-aria-components/Header';
import { Menu, MenuItem, MenuSection, MenuTrigger, SubmenuTrigger } from 'react-aria-components/Menu';
import { Popover, type PopoverProps } from 'react-aria-components/Popover';
import { Separator } from 'react-aria-components/Separator';
import { Text } from 'react-aria-components/Text';

import popoverStyles from '@/components/popover/popover.module.css';
import { SwitchIndicator } from '@/components/switch';
import { cx } from '@/lib/cx';
import { useMediaQuery } from '@/lib/use-media-query';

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
      /** The main thing to do: looks like a filled button. At most one per menu. */
      isPrimary?: boolean;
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
      /** Shows one item with the chosen option; the options open beside it. */
      isSubmenu?: boolean;
      /** The icon of that item. */
      icon?: ReactNode;
    }
  | {
      kind: 'toggle-group';
      id: string;
      /** Names the group for screen readers; it is not shown. */
      label: string;
      /** Each is on or off by itself, and the menu stays open so that its new state shows. */
      options: Array<{ id: string; label: string; icon?: ReactNode; description?: string; isSelected: boolean }>;
      onChange: (id: string, isSelected: boolean) => void;
    };

type RadioGroupEntry = Extract<MenuEntry, { kind: 'radio-group' }>;
type ToggleGroupEntry = Extract<MenuEntry, { kind: 'toggle-group' }>;

export interface MenuButtonProps {
  /** The button that opens it: a Button or IconButton (any React Aria button), with its own name. */
  trigger: ReactNode;
  /** Names the menu. */
  'aria-label': string;
  items: MenuEntry[];
  /**
   * Shown above the items and makes the menu roomier. Screen readers in a menu only hear items, so
   * say the same in `aria-label`, and put nothing here that can be pressed.
   */
  header?: ReactNode;
  placement?: PopoverProps['placement'];
}

/** A button that opens a menu. */
export function MenuButton({ trigger, 'aria-label': ariaLabel, items, header, placement }: MenuButtonProps) {
  // MenuTrigger labels the menu by the button; emptying that lets aria-label name it.
  const menu = (
    <Menu aria-label={ariaLabel} aria-labelledby="" className={styles.menu}>
      {items.map(renderEntry)}
    </Menu>
  );

  return (
    <MenuTrigger>
      {trigger}
      <Popover
        placement={placement}
        className={cx(popoverStyles.surface, styles.popover, header ? styles.withHeader : null)}
      >
        {header ? (
          <div className={styles.panel}>
            <div className={styles.header}>{header}</div>
            {menu}
          </div>
        ) : (
          menu
        )}
      </Popover>
    </MenuTrigger>
  );
}

function renderEntry(entry: MenuEntry) {
  if (entry.kind === 'divider') return <Separator key={entry.id} className={styles.divider} />;

  if (entry.kind === 'radio-group') return entry.isSubmenu ? renderSubmenu(entry) : renderRadioGroup(entry);
  if (entry.kind === 'toggle-group') return renderToggleGroup(entry);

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
      {...(entry.isPrimary ? { 'data-primary': true } : null)}
    >
      <ItemContent {...entry} />
    </MenuItem>
  );
}

function ItemContent({ icon, label, description }: { icon?: ReactNode; label: string; description?: string }) {
  return (
    <>
      {icon ? (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className={styles.text}>
        <Text slot="label">{label}</Text>
        {description ? (
          <Text slot="description" className={styles.description}>
            {description}
          </Text>
        ) : null}
      </span>
    </>
  );
}

function renderRadioGroup(entry: RadioGroupEntry) {
  // Option ids are only unique within their group; menu keys must be unique in the whole menu.
  const key = (value: string) => `${entry.id}:${value}`;

  return (
    <MenuSection
      key={entry.id}
      id={entry.id}
      aria-label={entry.isSubmenu ? entry.label : undefined}
      className={styles.group}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[key(entry.value)]}
      onSelectionChange={(keys) => {
        const chosen = entry.options.find((option) => keys !== 'all' && keys.has(key(option.id)));
        if (chosen) entry.onChange(chosen.id);
      }}
    >
      {/* In a submenu the item that opened it already shows the name. */}
      {entry.isSubmenu ? null : <Header className={styles.groupLabel}>{entry.label}</Header>}
      {entry.options.map((option) => (
        <MenuItem key={option.id} id={key(option.id)} textValue={option.label} className={styles.item}>
          <Check className={styles.check} aria-hidden="true" />
          <span className={styles.text}>{option.label}</span>
        </MenuItem>
      ))}
    </MenuSection>
  );
}

function renderSubmenu(entry: RadioGroupEntry) {
  const chosen = entry.options.find((option) => option.id === entry.value)?.label ?? '';

  return (
    <SubmenuTrigger key={entry.id}>
      <MenuItem id={`${entry.id}-submenu`} textValue={entry.label} className={styles.item}>
        {entry.icon ? (
          <span className={styles.icon} aria-hidden="true">
            {entry.icon}
          </span>
        ) : null}
        <Text slot="label" className={styles.text}>
          {entry.label}
        </Text>
        <Text slot="description" className={styles.value}>
          {chosen}
        </Text>
        <ChevronRight className={styles.chevron} aria-hidden="true" />
      </MenuItem>
      <SubmenuPopover>
        <Menu className={styles.menu}>{renderRadioGroup(entry)}</Menu>
      </SubmenuPopover>
    </SubmenuTrigger>
  );
}

/** Beside the menu, or over it where the screen has no room beside. */
function SubmenuPopover({ children }: { children: ReactNode }) {
  // Two menus side by side need about this much.
  const isNarrow = useMediaQuery('(max-width: 639px)');

  return (
    <Popover placement={isNarrow ? 'bottom end' : 'end top'} className={cx(popoverStyles.surface, styles.popover)}>
      {children}
    </Popover>
  );
}

function renderToggleGroup(entry: ToggleGroupEntry) {
  const key = (id: string) => `${entry.id}:${id}`;

  return (
    <MenuSection
      key={entry.id}
      id={entry.id}
      aria-label={entry.label}
      className={styles.group}
      selectionMode="multiple"
      shouldCloseOnSelect={false}
      selectedKeys={entry.options.filter((option) => option.isSelected).map((option) => key(option.id))}
      onSelectionChange={(keys) => {
        for (const option of entry.options) {
          const isSelected = keys === 'all' || keys.has(key(option.id));
          if (isSelected !== option.isSelected) entry.onChange(option.id, isSelected);
        }
      }}
    >
      {entry.options.map(({ id, isSelected, ...content }) => (
        <MenuItem key={id} id={key(id)} textValue={content.label} className={cx(styles.item, styles.toggle)}>
          <ItemContent {...content} />
          <SwitchIndicator isSelected={isSelected} />
        </MenuItem>
      ))}
    </MenuSection>
  );
}
