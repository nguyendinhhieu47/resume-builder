/** The MCP tools the server writes to the activity log. */
const TOOL_TONES = {
  create_document: 'edit',
  update_document_content: 'edit',
  patch_document_content: 'edit',
  update_document_design: 'edit',
  restore_version: 'edit',
  create_application: 'edit',
  update_application: 'edit',
  export_document_pdf: 'read',
} as const;

export type AgentAction = keyof typeof TOOL_TONES;

export interface ActivityDescription {
  /** `null` for a tool this version has no words for. */
  action: AgentAction | null;
  tone: 'edit' | 'read' | 'failed';
  /** The snapshot taken before the change, when there is one to go back to. */
  restore: { documentId: string; versionId: string } | null;
}

export function describeActivity(entry: {
  toolName: string;
  status: string;
  targetId?: string | null;
  versionId?: string | null;
}): ActivityDescription {
  const action = Object.hasOwn(TOOL_TONES, entry.toolName) ? (entry.toolName as AgentAction) : null;
  return {
    action,
    tone: entry.status === 'error' ? 'failed' : action ? TOOL_TONES[action] : 'edit',
    restore:
      entry.targetId && entry.versionId
        ? { documentId: entry.targetId, versionId: entry.versionId }
        : null,
  };
}
