'use client';

import type { ReactNode } from 'react';
import { I18nProvider } from 'react-aria-components/I18nProvider';

/**
 * Gives React Aria the server's locale, so it renders and hydrates in the same one. Without it
 * React Aria assumes en-US on the server and reads the browser's language on the client.
 */
export function AriaProvider({ locale, children }: { locale: string; children: ReactNode }) {
  return <I18nProvider locale={locale}>{children}</I18nProvider>;
}
