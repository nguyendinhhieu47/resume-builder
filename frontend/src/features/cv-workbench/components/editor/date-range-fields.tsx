'use client';

import { Checkbox } from '@/components/checkbox';

import { FormField } from './form-field';
import styles from './date-range-fields.module.css';

interface Dates {
  startDate: string;
  endDate: string | null;
  isCurrentRole?: boolean;
}

interface DateRangeFieldsProps {
  dates: Dates;
  onChange: (dates: Partial<Dates>) => void;
  startLabel: string;
  startPlaceholder: string;
  endLabel: string;
  endPlaceholder: string;
  /** Offers to say that it is still going on. */
  presentLabel?: string;
}

/** Start and end as free text, kept as typed: "2022", "04/2022" and half a date are all fine. */
export function DateRangeFields({
  dates,
  onChange,
  startLabel,
  startPlaceholder,
  endLabel,
  endPlaceholder,
  presentLabel,
}: DateRangeFieldsProps) {
  const isCurrent = presentLabel !== undefined && Boolean(dates.isCurrentRole);

  return (
    <>
      <FormField
        label={startLabel}
        placeholder={startPlaceholder}
        value={dates.startDate ?? ''}
        onChange={(startDate) => onChange({ startDate })}
      />
      {isCurrent ? null : (
        <FormField
          label={endLabel}
          placeholder={endPlaceholder}
          value={dates.endDate ?? ''}
          onChange={(endDate) => onChange({ endDate })}
        />
      )}
      {presentLabel !== undefined ? (
        <Checkbox
          className={styles.present}
          isSelected={isCurrent}
          // The end date stays in the CV, which shows "present" instead: it is back when this is
          // switched off again, also after closing the card or the page.
          onChange={(isCurrentRole) => onChange({ isCurrentRole })}
        >
          {presentLabel}
        </Checkbox>
      ) : null}
    </>
  );
}
