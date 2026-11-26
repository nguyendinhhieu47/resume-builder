import type { Metadata } from 'next';
import React from 'react';
import { redirect } from 'next/navigation';
import { verifySession } from '@/lib/auth/dal';
import { IntegrationsPanel } from '@/features/agent-integrations';

export const metadata: Metadata = {
  title: 'AI Agent Integrations (MCP) — EzCV',
  description: 'Connect Claude Code, Codex, Antigravity, or Cursor to EzCV via Model Context Protocol.',
};

export default async function AgentIntegrationsPage() {
  const session = await verifySession();
  if (session.role === 'guest') {
    redirect('/register?redirectTo=/settings/integrations');
  }
  return <IntegrationsPanel />;
}
