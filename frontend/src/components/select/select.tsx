'use client';

import type { ReactNode, Ref } from 'react';
import { Check, ChevronDown, CircleAlert } from 'lucide-react';
import { Button } from 'react-aria-components/Button';
import { Label } from 'react-aria-components/Label';
import { ListBox, ListBoxItem } from 'react-aria-components/ListBox';
import { Popover } from 'react-aria-components/Popover';
import {
  Select as AriaSelect,
  SelectValue,
  type SelectProps as AriaSelectProps,
} from 'react-aria-components/Select';
import { Text } from 'react-aria-components/Text';

import { FieldMessages, fieldStyles, type FieldVariant } from '@/components/field';
import popoverStyles from '@/components/popover/popover.module.css';
import { cx } from '@/lib/cx';

import styles from './select.module.css';

export interface SelectItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  description?: string;
  isDisabled?: boolean;
}

export interface SelectProps<T extends string>
  extends Omit<
    AriaSelectProps<SelectItem<T>>,
    | 'children'
    | 'className'
    | 'style'
    | 'selectedKey'
    | 'onSelectionChange'
    | 'placeholder'
    // A single, controlled selection through selectedKey only.
    | 'selectionMode'
    | 'defaultSelectedKey'
    | 'value'
    | 'defaultValue'
    | 'onChange'
  > {
  ref?: Ref<HTMLDivElement>;
  label: string;
  items: Array<SelectItem<T>>;
  selectedKey: T | null;
  onSelectionChange: (key: T) => void;
  /** Required: React Aria's own default has no Vietnamese. */
  placeholder: string;
  variant?: FieldVariant;
  supportingText?: ReactNode;
  /** Makes the field invalid. */
  errorMessage?: ReactNode;
  /** Hides the label from sight; it stays the field's accessible name. */
  hideLabel?: boolean;
  className?: string;
}

export function Select<T extends string>({
  label,
  items,
  selectedKey,
  onSelectionChange,
  placeholder,
  variant = 'filled',
  supportingText,
  errorMessage,
  hideLabel,
  isInvalid,
  validationBehavior = 'aria',
  className,
  ...props
}: SelectProps<T>) {
  const selectedIcon = items.find((item) => item.id === selectedKey)?.icon;

  return (
    <AriaSelect<SelectItem<T>>
      {...props}
      validationBehavior={validationBehavior}
      placeholder={placeholder}
      selectedKey={selectedKey}
      // Every key comes from `items`, so it is a T. A single select never clears itself.
      onSelectionChange={(key) => {
        if (key !== null) onSelectionChange(key as T);
      }}
      isInvalid={errorMessage ? true : isInvalid}
      className={cx(fieldStyles.field, fieldStyles[variant], hideLabel && fieldStyles.hideLabel, className)}
    >
      <Button className={cx(fieldStyles.container, styles.trigger, !hideLabel && styles.floating)}>
        {selectedIcon ? (
          <span className={fieldStyles.icon} aria-hidden="true">
            {selectedIcon}
          </span>
        ) : null}
        <span className={fieldStyles.control}>
          <SelectValue className={cx(fieldStyles.input, styles.value)}>
            {({ isPlaceholder, selectedText }) => (isPlaceholder ? placeholder : selectedText)}
          </SelectValue>
          <Label className={cx(fieldStyles.label, styles.label)}>{label}</Label>
        </span>
        <span className={fieldStyles.errorIcon} aria-hidden="true">
          <CircleAlert />
        </span>
        <ChevronDown className={styles.arrow} aria-hidden="true" />
      </Button>
      <FieldMessages supportingText={supportingText} errorMessage={errorMessage} />
      <Popover className={cx(popoverStyles.surface, styles.popover)} offset={4}>
        <ListBox items={items} className={styles.list}>
          {(item) => (
            <ListBoxItem
              id={item.id}
              textValue={item.label}
              isDisabled={item.isDisabled}
              className={styles.option}
            >
              {item.icon ? (
                <span className={styles.optionIcon} aria-hidden="true">
                  {item.icon}
                </span>
              ) : null}
              <span className={styles.optionText}>
                <Text slot="label">{item.label}</Text>
                {item.description ? (
                  <Text slot="description" className={styles.description}>
                    {item.description}
                  </Text>
                ) : null}
              </span>
              {/* Always there, so selecting does not move the text. */}
              <Check className={styles.check} aria-hidden="true" />
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}
