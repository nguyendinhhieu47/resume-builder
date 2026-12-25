import assert from 'node:assert/strict';
import test from 'node:test';

import { activeWorkspaceItem } from '../workspace-nav-active.ts';

const CASES: Array<[pathname: string, tab: string | null, expected: string]> = [
  ['/dashboard', null, 'documents'],
  ['/dashboard', 'trash', 'trash'],
  ['/dashboard', 'resume', 'documents'],
  ['/dashboard/templates', null, 'templates'],
  ['/applications', null, 'applications'],
  ['/settings/integrations', null, 'agents'],
  ['/settings/account', null, 'account'],
  ['/settings/credits', null, 'credits'],
  ['/settings/credits/orders/o-1', null, 'credits'],
  // `tab` means the trash on the documents page only.
  ['/dashboard/templates', 'trash', 'templates'],
  ['/applications', 'trash', 'applications'],
];

for (const [pathname, tab, expected] of CASES) {
  test(`${pathname}${tab ? `?tab=${tab}` : ''} is ${expected}`, () => {
    assert.equal(activeWorkspaceItem(pathname, tab), expected);
  });
}
