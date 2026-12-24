import { createContext, type ReactNode } from 'react';

/** What the page header shows at its end on phones: the shell provides the account menu here. */
export const PageHeaderAccountContext = createContext<ReactNode>(null);
