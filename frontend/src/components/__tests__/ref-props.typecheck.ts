/**
 * Checked by `npm run typecheck` only (the name keeps it out of `npm test`): every component that
 * wraps React Aria takes a `ref` typed for the element it renders.
 */

import type { Ref } from 'react';

import type { ButtonProps } from '@/components/button';
import type { CardButtonProps } from '@/components/card-button';
import type { CheckboxProps } from '@/components/checkbox';
import type { ChipProps, FilterChipProps, InputChipProps } from '@/components/chip';
import type { CodeFieldProps } from '@/components/code-field';
import type { AlertDialogProps, DialogProps } from '@/components/dialog';
import type { FabProps } from '@/components/fab';
import type { IconButtonProps, ToggleIconButtonProps } from '@/components/icon-button';
import type { LinkButtonProps } from '@/components/link-button';
import type { ProgressProps } from '@/components/progress';
import type { RadioGroupProps, RadioProps } from '@/components/radio-group';
import type { SegmentedButtonProps } from '@/components/segmented-button';
import type { SelectProps } from '@/components/select';
import type { SheetProps } from '@/components/sheet';
import type { SliderProps } from '@/components/slider';
import type { SwitchProps } from '@/components/switch';
import type { TabListProps, TabPanelProps, TabsProps } from '@/components/tabs';
import type { TextFieldProps } from '@/components/text-field';
import type { RichTooltipProps } from '@/components/tooltip';

type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<T extends true> = T;
type Prop<P, K extends string> = K extends keyof P ? NonNullable<P[K]> : never;
/** `P[K]` is a ref to exactly an `E`. */
type Takes<P, E, K extends string = 'ref'> = Equals<Prop<P, K>, NonNullable<Ref<E>>>;

export type RefProps = [
  Expect<Takes<ButtonProps, HTMLButtonElement>>,
  Expect<Takes<IconButtonProps, HTMLButtonElement>>,
  Expect<Takes<ToggleIconButtonProps, HTMLButtonElement>>,
  Expect<Takes<FabProps, HTMLButtonElement>>,
  Expect<Takes<ChipProps, HTMLButtonElement>>,
  Expect<Takes<FilterChipProps, HTMLButtonElement>>,
  Expect<Takes<InputChipProps, HTMLSpanElement>>,
  Expect<Takes<CardButtonProps, HTMLButtonElement>>,
  Expect<Takes<RichTooltipProps, HTMLButtonElement>>,
  Expect<Takes<TextFieldProps, HTMLDivElement>>,
  Expect<Takes<TextFieldProps, HTMLInputElement | HTMLTextAreaElement, 'inputRef'>>,
  Expect<Takes<CodeFieldProps, HTMLDivElement>>,
  Expect<Takes<CodeFieldProps, HTMLInputElement, 'inputRef'>>,
  Expect<Takes<SelectProps<string>, HTMLDivElement>>,
  Expect<Takes<CheckboxProps, HTMLDivElement>>,
  Expect<Takes<RadioGroupProps, HTMLDivElement>>,
  Expect<Takes<RadioProps, HTMLDivElement>>,
  Expect<Takes<SwitchProps, HTMLDivElement>>,
  Expect<Takes<SliderProps, HTMLDivElement>>,
  Expect<Takes<SegmentedButtonProps<string>, HTMLDivElement>>,
  Expect<Takes<TabsProps, HTMLDivElement>>,
  Expect<Takes<TabListProps<string>, HTMLDivElement>>,
  Expect<Takes<TabPanelProps, HTMLDivElement>>,
  Expect<Takes<DialogProps, HTMLElement>>,
  Expect<Takes<AlertDialogProps, HTMLElement>>,
  Expect<Takes<SheetProps, HTMLElement>>,
  Expect<Takes<ProgressProps, HTMLDivElement>>,
];

// The link variants take the anchor's ref through next/link's props.
export type LinkRefProp = Expect<'ref' extends keyof LinkButtonProps ? true : false>;
