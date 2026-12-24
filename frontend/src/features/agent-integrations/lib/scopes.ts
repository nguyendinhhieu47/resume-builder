/** Every permission a key can have, and the message that says it in words. */
export const SCOPE_KEYS = {
  'documents:read': 'scopeReadDocs',
  'documents:write': 'scopeWriteDocs',
  'applications:read': 'scopeReadApps',
  'applications:write': 'scopeWriteApps',
} as const;

export type AgentScope = keyof typeof SCOPE_KEYS;

export const AGENT_SCOPES = Object.keys(SCOPE_KEYS) as AgentScope[];
