export type McpClientKind = 'claude-code' | 'codex' | 'antigravity' | 'cursor' | 'http';

export interface ClientSnippet {
  id: McpClientKind;
  label: string;
  filenameOrHint: string;
  code: string;
}

/** MCP lives same-origin with the site (`/mcp`), next to the Go API at `/api/v1`. */
export function resolveMcpEndpointUrl(apiBase?: string): string {
  const siteOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const raw = (apiBase || `${siteOrigin}/api/v1`).trim();
  try {
    const u = new URL(raw);
    return `${u.origin}/mcp`;
  } catch {
    return raw.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '') + '/mcp';
  }
}

export function generateClientSnippets(params: {
  mcpUrl: string;
  token: string;
}): ClientSnippet[] {
  const url = params.mcpUrl.trim().replace(/\/+$/, '');
  const token = params.token.trim();

  const claudeCode = `claude mcp add --transport http ezcv ${url} \\\n  --header "Authorization: Bearer ${token}"`;

  const codex = `# 1. Export your token in shell:\nexport EZCV_TOKEN="${token}"\n\n# 2. Add to ~/.codex/config.toml:\n[mcp_servers.ezcv]\nurl = "${url}"\nbearer_token_env_var = "EZCV_TOKEN"`;

  const antigravity = JSON.stringify(
    {
      mcpServers: {
        ezcv: {
          serverUrl: url,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2
  );

  const cursor = JSON.stringify(
    {
      mcpServers: {
        ezcv: {
          command: 'npx',
          args: [
            '-y',
            'mcp-remote',
            url,
            '--header',
            `Authorization: Bearer ${token}`,
          ],
        },
      },
    },
    null,
    2
  );

  const http = `Endpoint: ${url}\nMethod:   POST (MCP Streamable HTTP)\nHeader:   Authorization: Bearer ${token}`;

  return [
    { id: 'claude-code', label: 'Claude Code', filenameOrHint: 'Terminal command', code: claudeCode },
    { id: 'codex', label: 'Codex', filenameOrHint: '~/.codex/config.toml', code: codex },
    { id: 'antigravity', label: 'Antigravity', filenameOrHint: 'mcp_config.json', code: antigravity },
    { id: 'cursor', label: 'Cursor / Stdio', filenameOrHint: '.cursor/mcp.json', code: cursor },
    { id: 'http', label: 'Raw HTTP', filenameOrHint: 'Custom MCP client', code: http },
  ];
}
