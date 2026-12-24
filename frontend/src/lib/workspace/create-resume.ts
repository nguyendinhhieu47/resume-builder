import { resumeDraftFromChoice, type NewResumeChoice, type NewResumeContext } from './create-resume-draft';
import { createWorkspaceDocument } from './create-document';
import type { StoredDocumentRecord } from './types';
import type { WorkOwner } from './work-owner';

export type { NewResumeChoice, NewResumeContext, NewResumeStartMode } from './create-resume-draft';

/** Creates the résumé and returns the stored document. The caller stops a second press and reports errors. */
export function createResumeFromChoice(
  choice: NewResumeChoice,
  ctx: NewResumeContext,
  owner?: WorkOwner,
): Promise<StoredDocumentRecord> {
  return createWorkspaceDocument(resumeDraftFromChoice(choice, ctx), owner);
}
