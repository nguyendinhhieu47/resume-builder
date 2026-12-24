'use client';

import type { ReactNode, Ref } from 'react';
import { Info } from 'lucide-react';
import { Dialog, DialogTrigger } from 'react-aria-components/Dialog';
import { Heading } from 'react-aria-components/Heading';
import { Popover } from 'react-aria-components/Popover';

import { IconButton } from '@/components/icon-button';
import popoverStyles from '@/components/popover/popover.module.css';

export interface RichTooltipProps {
  ref?: Ref<HTMLButtonElement>;
  title?: string;
  content: ReactNode;
  /** Names the button, and the popover when it has no title. */
  triggerLabel: string;
  icon?: ReactNode;
}

/** An explanation behind an icon button. It opens on press, so it works on touch. */
export function RichTooltip({ title, content, triggerLabel, icon, ref }: RichTooltipProps) {
  return (
    <DialogTrigger>
      <IconButton ref={ref} aria-label={triggerLabel} size="s">
        {icon ?? <Info />}
      </IconButton>
      <Popover placement="top" className={popoverStyles.surface}>
        <Dialog aria-label={title ? undefined : triggerLabel} className={popoverStyles.content}>
          {title ? (
            <Heading slot="title" className={popoverStyles.title}>
              {title}
            </Heading>
          ) : null}
          {content}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
