import { resumeDraftFromChoice, type NewResumeChoice, type NewResumeContext } from './create-resume-draft';
import { createWorkspaceDocument } from './create-document';
import type { StoredDocumentRecord } from './types';

export type { NewResumeChoice, NewResumeContext, NewResumeStartMode } from './create-resume-draft';

/** Creates the résumé and returns the stored document. The caller stops a second press and reports errors. */
export function createResumeFromChoice(
  choice: NewResumeChoice,
  ctx: NewResumeContext,
): Promise<StoredDocumentRecord> {
  return createWorkspaceDocument(resumeDraftFromChoice(choice, ctx));
}
