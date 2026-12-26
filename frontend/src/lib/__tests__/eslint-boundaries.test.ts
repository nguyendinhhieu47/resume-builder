import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ESLint } from 'eslint';

const eslint = new ESLint();

/** Whether the boundary rule refuses `source` imported in `file`. */
async function isRefused(file: string, source: string): Promise<boolean> {
  const [result] = await eslint.lintText(`import { x } from '${source}';\nexport const y = x;\n`, { filePath: file });
  return result.messages.some(({ ruleId }) => ruleId === 'boundaries/dependencies');
}

const REFUSED = [
  ['src/components/probe.tsx', '@/features/dashboard'],
  ['src/components/chip/probe.tsx', '../../features/dashboard'],
  ['src/lib/probe.ts', '@/features/dashboard'],
  ['src/lib/auth/probe.ts', '@/app/layout'],
  ['src/contracts/probe.ts', '@/lib/cx'],
  ['src/features/blog/lib/probe.ts', '@/app/layout'],
  ['src/features/blog/lib/probe.ts', '@/features/dashboard/lib/new-letter'],
  ['src/features/public-viewer/probe.ts', '@/features/dashboard/lib/new-letter'],
] as const;

const ALLOWED = [
  ['src/app/probe.tsx', '@/features/dashboard'],
  ['src/features/dashboard/probe.ts', '@/features/ai-credits'],
  ['src/features/dashboard/probe.ts', '@/features/dashboard/lib/new-letter'],
  ['src/features/dashboard/hooks/probe.ts', '../lib/new-letter'],
  ['src/features/public-viewer/probe.ts', '@/features/cv-workbench/lib/export-utils'],
  ['src/lib/probe.ts', '@/contracts/user'],
] as const;

test('ESLint refuses the imports that the layers forbid', async () => {
  for (const [file, source] of REFUSED) assert.ok(await isRefused(file, source), `${file} may import ${source}`);
});

test('ESLint lets the other imports through', async () => {
  for (const [file, source] of ALLOWED) assert.ok(!(await isRefused(file, source)), `${file} may not import ${source}`);
});
