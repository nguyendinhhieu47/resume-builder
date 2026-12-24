'use client';

import type { Ref } from 'react';
import { Label } from 'react-aria-components/Label';
import {
  Slider as AriaSlider,
  SliderOutput,
  SliderThumb,
  SliderTrack,
  type SliderProps as AriaSliderProps,
} from 'react-aria-components/Slider';

import { cx } from '@/lib/cx';

import styles from './slider.module.css';
import { tickFractions } from './tick-fractions';

export interface SliderProps
  extends Omit<AriaSliderProps<number>, 'children' | 'className' | 'style' | 'orientation'> {
  ref?: Ref<HTMLDivElement>;
  label: string;
  /** Marks every step, for a slider with few of them. */
  ticks?: boolean;
  showValue?: boolean;
  /** Submits the value with a form. */
  name?: string;
  className?: string;
}

export function Slider({
  label,
  ticks,
  showValue = true,
  name,
  minValue = 0,
  maxValue = 100,
  step = 1,
  className,
  ...props
}: SliderProps) {
  return (
    <AriaSlider<number>
      {...props}
      minValue={minValue}
      maxValue={maxValue}
      step={step}
      className={cx(styles.slider, className)}
    >
      <div className={styles.header}>
        <Label className={styles.label}>{label}</Label>
        {showValue ? <SliderOutput className={styles.value} /> : null}
      </div>
      <SliderTrack
        className={styles.track}
        style={({ state }) => ({ ['--slider-percent' as string]: `${state.getThumbPercent(0) * 100}%` })}
      >
        {({ state }) => (
          <>
            <span className={styles.active} />
            <span className={styles.inactive} />
            {/* Without ticks, one stop still shows where the track ends. */}
            {(ticks ? tickFractions(minValue, maxValue, step) : [1]).map((fraction) =>
              // The handle covers the stop it stands on.
              Math.abs(fraction - state.getThumbPercent(0)) < 1e-6 ? null : (
                <span
                  key={fraction}
                  className={cx(styles.stop, fraction < state.getThumbPercent(0) && styles.passed)}
                  style={{ left: `${fraction * 100}%` }}
                />
              ),
            )}
            <SliderThumb name={name} className={styles.thumb} />
          </>
        )}
      </SliderTrack>
    </AriaSlider>
  );
}
