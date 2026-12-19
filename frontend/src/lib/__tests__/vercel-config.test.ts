import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

interface Rewrite {
  source: string;
  destination: { service: string };
}

interface VercelConfig {
  rewrites: Rewrite[];
  services: Record<
    string,
    { root?: string; entrypoint?: string; runtime?: string; framework?: string; buildCommand?: string }
  >;
  schedules: Record<string, { schedule: string; path: string; requestMethod?: string }>;
}

// vercel.json lives at the repo root, three levels above frontend/src/lib/__tests__.
const config = JSON.parse(
  readFileSync(new URL('../../../../vercel.json', import.meta.url), 'utf8')
) as VercelConfig;

function indexOfSource(source: string): number {
  return config.rewrites.findIndex((r) => r.source === source);
}

test('API and MCP rewrites route to the backend before the catch-all', () => {
  const api = indexOfSource('/api/v1/(.*)');
  const mcp = indexOfSource('/mcp');
  const mcpSub = indexOfSource('/mcp/(.*)');
  const catchAll = indexOfSource('/(.*)');
  assert.ok(api >= 0 && mcp >= 0 && mcpSub >= 0 && catchAll >= 0);
  for (const i of [api, mcp, mcpSub]) {
    assert.equal(config.rewrites[i].destination.service, 'backend');
    assert.ok(i < catchAll, `rewrite ${config.rewrites[i].source} must precede the catch-all`);
  }
});

test('the catch-all rewrite is last and targets the frontend', () => {
  const last = config.rewrites[config.rewrites.length - 1];
  assert.equal(last.source, '/(.*)');
  assert.equal(last.destination.service, 'frontend');
});

test('the backend service runs `ezcv api` as a native Go server without a container runtime', () => {
  const backend = config.services.backend;
  assert.equal(backend.framework, 'go');
  assert.equal(backend.entrypoint, 'cmd/ezcv/main.go');
  // Vercel starts the binary without arguments, so the build bakes in the `api` command.
  assert.match(backend.buildCommand ?? '', /-X main\.defaultCommand=api/);
  assert.match(backend.buildCommand ?? '', /-o "\$VERCEL_OUTPUT_FILE" \.\/cmd\/ezcv$/);
  assert.equal('runtime' in backend, false);
});

test('the frontend service pins Next.js because its root also holds a Dockerfile', () => {
  assert.equal(config.services.frontend.framework, 'nextjs');
});

test('the maintenance schedule posts to the maintenance endpoint', () => {
  const maintenance = config.schedules.maintenance;
  assert.equal(maintenance.path, '/api/v1/internal/jobs/maintenance');
  assert.equal(maintenance.requestMethod, 'POST');
});
