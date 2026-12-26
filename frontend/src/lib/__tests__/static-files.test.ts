import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import * as staticFiles from '../static-files.ts';

test('each address carries the hash of its file', () => {
  for (const address of Object.values(staticFiles)) {
    const [file, version] = address.split('?v=');
    const bytes = readFileSync(new URL(`../../../public${file}`, import.meta.url));
    assert.equal(version, createHash('sha256').update(bytes).digest('hex').slice(0, 8), file);
  }
});
