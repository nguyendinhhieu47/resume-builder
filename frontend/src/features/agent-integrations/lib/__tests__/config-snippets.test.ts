import assert from 'node:assert/strict';
import test from 'node:test';
import { generateClientSnippets, resolveMcpEndpointUrl } from '../config-snippets.ts';

test('resolveMcpEndpointUrl strips /api/v1 suffix cleanly', () => {
  assert.equal(resolveMcpEndpointUrl('http://localhost:8080/api/v1'), 'http://localhost:8080/mcp');
  assert.equal(resolveMcpEndpointUrl('https://api.ezcv.app/api/v1/'), 'https://api.ezcv.app/mcp');
});

test('generateClientSnippets outputs valid snippets for all 5 MCP clients', () => {
  const snippets = generateClientSnippets({
    mcpUrl: 'https://api.ezcv.app/mcp/',
    token: 'ezcv_pair_123456',
  });
  assert.equal(snippets.length, 5);

  const byId = Object.fromEntries(snippets.map((s) => [s.id, s]));
  assert.match(byId['claude-code'].code, /claude mcp add --transport http ezcv https:\/\/api\.ezcv\.app\/mcp/);
  assert.match(byId['claude-code'].code, /Bearer ezcv_pair_123456/);
  assert.match(byId['codex'].code, /url = "https:\/\/api\.ezcv\.app\/mcp"/);
  assert.match(byId['codex'].code, /EZCV_TOKEN="ezcv_pair_123456"/);

  const agParsed = JSON.parse(byId['antigravity'].code);
  assert.equal(agParsed.mcpServers.ezcv.serverUrl, 'https://api.ezcv.app/mcp');
  assert.equal(agParsed.mcpServers.ezcv.headers.Authorization, 'Bearer ezcv_pair_123456');

  const cursorParsed = JSON.parse(byId['cursor'].code);
  assert.equal(cursorParsed.mcpServers.ezcv.command, 'npx');
  assert.ok(cursorParsed.mcpServers.ezcv.args.includes('https://api.ezcv.app/mcp'));
});
