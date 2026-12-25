import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';

/** What the form of one entry gets; its card has the title, the menu and the frame. */
export interface EntryFormProps {
  builder: UseCvBuilderReturn;
  entryId: string;
}
