'use client';

import { useId } from 'react';
import { Info, TriangleAlert } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { Checkbox } from '@/components/checkbox';

import type { GuestMerge } from './use-guest-merge';

import styles from './auth-form.module.css';

/** Asks whether what a guest made goes into the account, and says what happens to it. */
export function GuestWorkChoice({ merge, isPending }: { merge: GuestMerge; isPending: boolean }) {
  const t = useTranslations('common.auth');
  const format = useFormatter();
  const hintId = useId();
  const { view, isChecked, setChecked, isUncertain, checkboxRef } = merge;
  if (!view) return null;

  const items = format.list(view.map(({ key, count }) => t(key, { count })));
  const hint = !isChecked ? 'mergeDiscarded' : isUncertain ? 'mergeUnknownHint' : 'mergeMoved';
  return (
    <div className={styles.merge} data-status={isChecked ? 'info' : 'warning'}>
      <Checkbox
        ref={checkboxRef}
        className={styles.mergeCheck}
        isSelected={isChecked}
        onChange={setChecked}
        isReadOnly={isPending}
        aria-describedby={hintId}
      >
        {view.length > 0 ? t('mergeKeep', { items }) : t('mergeUnknown')}
      </Checkbox>
      <p className={styles.mergeHint} id={hintId}>
        {isChecked ? <Info aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
        <span>{t(hint)}</span>
      </p>
    </div>
  );
}
