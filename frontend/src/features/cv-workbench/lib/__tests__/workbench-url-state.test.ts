import assert from 'node:assert/strict';
import test from 'node:test';
import { BLANK_CV } from '../cv-history-reducer.ts';
import {
  buildWorkbenchUrl,
  parseWorkbenchUrlState,
  planSelectionTransition,
  planViewModeTransition,
  readNavMarker,
  resolveValidSelection,
  withNavMarker,
} from '../workbench-url-state.ts';
import { buildUpdatedSearchUrl, parseAllowedQueryParam } from '../../../../lib/url-state.ts';

test('parseWorkbenchUrlState handles defaults, valid states, and invalid/non-canonical params', () => {
  assert.deepEqual(parseWorkbenchUrlState(undefined), {
    state: { viewMode: 'split', selection: null },
    hadInvalidParams: false,
  });

  assert.deepEqual(
    parseWorkbenchUrlState('?id=doc-1&section=experience&entry=exp-42'),
    {
      state: {
        viewMode: 'split',
        selection: { kind: 'item', sectionId: 'experience', itemId: 'exp-42' },
      },
      hadInvalidParams: false,
    }
  );

  assert.deepEqual(parseWorkbenchUrlState('?tab=split'), {
    state: { viewMode: 'split', selection: null },
    hadInvalidParams: true,
  });

  assert.deepEqual(parseWorkbenchUrlState('?tab=bogus&section=unknown&entry=123'), {
    state: { viewMode: 'split', selection: null },
    hadInvalidParams: true,
  });

  assert.deepEqual(parseWorkbenchUrlState('?section=header&entry=extra'), {
    state: { viewMode: 'split', selection: { kind: 'header' } },
    hadInvalidParams: true,
  });

  assert.deepEqual(parseWorkbenchUrlState('?tab=templates&section=experience&entry=e1'), {
    state: {
      viewMode: 'templates',
      selection: { kind: 'item', sectionId: 'experience', itemId: 'e1' },
    },
    hadInvalidParams: true,
  });
});

test('buildWorkbenchUrl omits defaults, preserves unrelated params/hash, and strips drill params on spokes', () => {
  assert.equal(
    buildWorkbenchUrl(
      { pathname: '/cv-builder', search: '?id=doc-1&tab=templates&section=experience', hash: '#top' },
      { viewMode: 'split', selection: null }
    ),
    '/cv-builder?id=doc-1#top'
  );

  assert.equal(
    buildWorkbenchUrl(
      { pathname: '/cv-builder', search: '?template=modern-minimal' },
      { viewMode: 'split', selection: { kind: 'item', sectionId: 'projects', itemId: 'p1' } },
      { documentId: 'doc-9' }
    ),
    '/cv-builder?template=modern-minimal&id=doc-9&section=projects&entry=p1'
  );

  assert.equal(
    buildWorkbenchUrl(
      { pathname: '/cv-builder', search: '?id=doc-9&section=projects&entry=p1' },
      { viewMode: 'design', selection: { kind: 'item', sectionId: 'projects', itemId: 'p1' } }
    ),
    '/cv-builder?id=doc-9&tab=design'
  );
});

test('planViewModeTransition implements Hub & Spoke without trapping Back', () => {
  const loc = { pathname: '/cv-builder', search: '?id=doc-1&section=experience&entry=e1' };

  const toTemplates = planViewModeTransition({
    currentMode: 'split',
    nextMode: 'templates',
    currentSelection: { kind: 'item', sectionId: 'experience', itemId: 'e1' },
    currentMarker: null,
    location: loc,
  });
  assert.deepEqual(toTemplates, {
    type: 'push',
    url: '/cv-builder?id=doc-1&tab=templates',
    marker: { kind: 'spoke', fromSplit: true },
  });

  const toDesign = planViewModeTransition({
    currentMode: 'templates',
    nextMode: 'design',
    currentSelection: { kind: 'item', sectionId: 'experience', itemId: 'e1' },
    currentMarker: { kind: 'spoke', fromSplit: true },
    location: { pathname: '/cv-builder', search: '?id=doc-1&tab=templates' },
  });
  assert.deepEqual(toDesign, {
    type: 'replace',
    url: '/cv-builder?id=doc-1&tab=design',
    marker: { kind: 'spoke', fromSplit: true },
  });

  const backToSplit = planViewModeTransition({
    currentMode: 'design',
    nextMode: 'split',
    currentSelection: { kind: 'item', sectionId: 'experience', itemId: 'e1' },
    currentMarker: { kind: 'spoke', fromSplit: true },
    location: { pathname: '/cv-builder', search: '?id=doc-1&tab=design' },
  });
  assert.deepEqual(backToSplit, { type: 'back', delta: -1 });

  const deepLinkToSplit = planViewModeTransition({
    currentMode: 'design',
    nextMode: 'split',
    currentSelection: null,
    currentMarker: null,
    location: { pathname: '/cv-builder', search: '?id=doc-1&tab=design' },
  });
  assert.deepEqual(deepLinkToSplit, {
    type: 'replace',
    url: '/cv-builder?id=doc-1',
    marker: null,
  });
});

test('planSelectionTransition handles drill-down, PDF jumps, lateral switches, and deep-link fallbacks', () => {
  const loc = { pathname: '/cv-builder', search: '?id=doc-1' };

  // Overview -> Section
  const toSection = planSelectionTransition({
    viewMode: 'split',
    currentSelection: null,
    nextSelection: { kind: 'section', sectionId: 'experience' },
    currentMarker: null,
    location: loc,
  });
  assert.deepEqual(toSection, {
    type: 'push',
    url: '/cv-builder?id=doc-1&section=experience',
    marker: { kind: 'drill', depth: 1, stepsToOverview: 1, parentSteps: 1 },
  });

  // Section -> Item (same section)
  const toItem = planSelectionTransition({
    viewMode: 'split',
    currentSelection: { kind: 'section', sectionId: 'experience' },
    nextSelection: { kind: 'item', sectionId: 'experience', itemId: 'exp-1' },
    currentMarker: { kind: 'drill', depth: 1, stepsToOverview: 1, parentSteps: 1 },
    location: { pathname: '/cv-builder', search: '?id=doc-1&section=experience' },
  });
  assert.deepEqual(toItem, {
    type: 'push',
    url: '/cv-builder?id=doc-1&section=experience&entry=exp-1',
    marker: { kind: 'drill', depth: 2, stepsToOverview: 2, parentSteps: 1 },
  });

  // Lateral Item -> Item (same section) replaces
  const lateralItem = planSelectionTransition({
    viewMode: 'split',
    currentSelection: { kind: 'item', sectionId: 'experience', itemId: 'exp-1' },
    nextSelection: { kind: 'item', sectionId: 'experience', itemId: 'exp-2' },
    currentMarker: { kind: 'drill', depth: 2, stepsToOverview: 2, parentSteps: 1 },
    location: { pathname: '/cv-builder', search: '?id=doc-1&section=experience&entry=exp-1' },
  });
  assert.deepEqual(lateralItem, {
    type: 'replace',
    url: '/cv-builder?id=doc-1&section=experience&entry=exp-2',
    marker: { kind: 'drill', depth: 2, stepsToOverview: 2, parentSteps: 1 },
  });

  // Item -> Section arrow goes back 1 step
  const itemBackToSection = planSelectionTransition({
    viewMode: 'split',
    currentSelection: { kind: 'item', sectionId: 'experience', itemId: 'exp-2' },
    nextSelection: { kind: 'section', sectionId: 'experience' },
    currentMarker: { kind: 'drill', depth: 2, stepsToOverview: 2, parentSteps: 1 },
    location: { pathname: '/cv-builder', search: '?id=doc-1&section=experience&entry=exp-2' },
  });
  assert.deepEqual(itemBackToSection, { type: 'back', delta: -1 });

  // Direct PDF click from Overview -> Item pushes 1 step with parentSteps: 0
  const directPdfClick = planSelectionTransition({
    viewMode: 'split',
    currentSelection: null,
    nextSelection: { kind: 'item', sectionId: 'projects', itemId: 'proj-1' },
    currentMarker: null,
    location: loc,
  });
  assert.deepEqual(directPdfClick, {
    type: 'push',
    url: '/cv-builder?id=doc-1&section=projects&entry=proj-1',
    marker: { kind: 'drill', depth: 2, stepsToOverview: 1, parentSteps: 0 },
  });

  // Cross-section PDF jump from Item -> Item in another section replaces and resets parentSteps to 0
  const crossSectionJump = planSelectionTransition({
    viewMode: 'split',
    currentSelection: { kind: 'item', sectionId: 'experience', itemId: 'exp-1' },
    nextSelection: { kind: 'item', sectionId: 'projects', itemId: 'proj-1' },
    currentMarker: { kind: 'drill', depth: 2, stepsToOverview: 2, parentSteps: 1 },
    location: { pathname: '/cv-builder', search: '?id=doc-1&section=experience&entry=exp-1' },
  });
  assert.deepEqual(crossSectionJump, {
    type: 'replace',
    url: '/cv-builder?id=doc-1&section=projects&entry=proj-1',
    marker: { kind: 'drill', depth: 2, stepsToOverview: 2, parentSteps: 0 },
  });

  // Return to Overview from 2-step drill uses delta: -2
  const backToOverview = planSelectionTransition({
    viewMode: 'split',
    currentSelection: { kind: 'item', sectionId: 'projects', itemId: 'proj-1' },
    nextSelection: null,
    currentMarker: { kind: 'drill', depth: 2, stepsToOverview: 2, parentSteps: 0 },
    location: { pathname: '/cv-builder', search: '?id=doc-1&section=projects&entry=proj-1' },
  });
  assert.deepEqual(backToOverview, { type: 'back', delta: -2 });

  // Deep-linked entry returning to Overview without marker uses replace
  const deepLinkOverview = planSelectionTransition({
    viewMode: 'split',
    currentSelection: { kind: 'item', sectionId: 'projects', itemId: 'proj-1' },
    nextSelection: null,
    currentMarker: null,
    location: { pathname: '/cv-builder', search: '?id=doc-1&section=projects&entry=proj-1' },
  });
  assert.deepEqual(deepLinkOverview, {
    type: 'replace',
    url: '/cv-builder?id=doc-1',
    marker: null,
  });

  // forceReplace updates in-place; spoke tab is a no-op
  const forced = planSelectionTransition({
    viewMode: 'split',
    currentSelection: { kind: 'item', sectionId: 'skills', itemId: 'skill-0' },
    nextSelection: { kind: 'item', sectionId: 'skills', itemId: 'skill-1' },
    currentMarker: { kind: 'drill', depth: 2, stepsToOverview: 2, parentSteps: 1 },
    location: { pathname: '/cv-builder', search: '?id=doc-1&section=skills&entry=skill-0' },
    forceReplace: true,
  });
  assert.deepEqual(forced, {
    type: 'replace',
    url: '/cv-builder?id=doc-1&section=skills&entry=skill-1',
    marker: { kind: 'drill', depth: 2, stepsToOverview: 2, parentSteps: 1 },
  });

  const onSpoke = planSelectionTransition({
    viewMode: 'templates',
    currentSelection: null,
    nextSelection: { kind: 'section', sectionId: 'experience' },
    currentMarker: null,
    location: { pathname: '/cv-builder', search: '?id=doc-1&tab=templates' },
  });
  assert.deepEqual(onSpoke, { type: 'none' });
});

test('withNavMarker preserves Next.js router state keys and resolveValidSelection falls back cleanly', () => {
  const nextState = { __NA: true, _N: 'abc' };
  const merged = withNavMarker(nextState, { kind: 'spoke', fromSplit: true });
  assert.equal(merged.__NA, true);
  assert.equal(merged._N, 'abc');
  assert.deepEqual(readNavMarker(merged), { kind: 'spoke', fromSplit: true });

  const cleared = withNavMarker(merged, null);
  assert.equal(cleared.__NA, true);
  assert.equal(readNavMarker(cleared), null);

  const content = {
    ...BLANK_CV.content,
    experience: [
      {
        id: 'exp-1',
        company: 'Acme',
        position: 'Engineer',
        startDate: '2023',
        endDate: 'Present',
        isCurrentRole: false,
        highlights: [],
        hidden: false,
      },
    ],
  };

  assert.deepEqual(
    resolveValidSelection({ kind: 'item', sectionId: 'experience', itemId: 'exp-1' }, content),
    { kind: 'item', sectionId: 'experience', itemId: 'exp-1' }
  );
  assert.deepEqual(
    resolveValidSelection({ kind: 'item', sectionId: 'experience', itemId: 'missing' }, content),
    { kind: 'section', sectionId: 'experience' }
  );
});

test('url-state helpers parse allow-listed params and preserve unrelated query params and hash', () => {
  const views = ['kanban', 'table'] as const;
  assert.equal(parseAllowedQueryParam('?view=table', 'view', 'kanban', views), 'table');
  assert.equal(parseAllowedQueryParam('?view=invalid', 'view', 'kanban', views), 'kanban');
  assert.equal(parseAllowedQueryParam('', 'view', 'kanban', views), 'kanban');

  assert.equal(
    buildUpdatedSearchUrl('/applications', '?foo=bar', '#list', 'view', 'table', 'kanban'),
    '/applications?foo=bar&view=table#list'
  );
  assert.equal(
    buildUpdatedSearchUrl('/applications', '?view=table', '', 'view', 'kanban', 'kanban'),
    '/applications'
  );
});

test('an entry opened from a deep-linked section has no overview behind it to go back to', () => {
  const toItem = planSelectionTransition({
    viewMode: 'split',
    currentSelection: { kind: 'section', sectionId: 'experience' },
    nextSelection: { kind: 'item', sectionId: 'experience', itemId: 'exp-1' },
    currentMarker: null,
    location: { pathname: '/cv-builder', search: '?id=doc-1&section=experience' },
  });
  assert.equal(toItem.type, 'push');
  const marker = toItem.type === 'push' ? toItem.marker : null;
  assert.deepEqual(marker, { kind: 'drill', depth: 2, stepsToOverview: 0, parentSteps: 1 });

  const from = {
    viewMode: 'split',
    currentSelection: { kind: 'item', sectionId: 'experience', itemId: 'exp-1' },
    currentMarker: marker,
    location: { pathname: '/cv-builder', search: '?id=doc-1&section=experience&entry=exp-1' },
  } as const;
  assert.deepEqual(planSelectionTransition({ ...from, nextSelection: null }), {
    type: 'replace',
    url: '/cv-builder?id=doc-1',
    marker: null,
  });
  assert.deepEqual(
    planSelectionTransition({ ...from, nextSelection: { kind: 'section', sectionId: 'experience' } }),
    { type: 'back', delta: -1 }
  );
});

test('moving sideways in a deep-linked section keeps the way back to it', () => {
  const at = (itemId: string) => ({
    viewMode: 'split' as const,
    currentSelection: { kind: 'item' as const, sectionId: 'awards' as const, itemId },
    location: { pathname: '/cv-builder', search: `?id=doc-1&section=awards&entry=${itemId}` },
  });
  const marker = { kind: 'drill', depth: 2, stepsToOverview: 0, parentSteps: 1 } as const;

  assert.deepEqual(
    planSelectionTransition({
      ...at('A'),
      currentMarker: marker,
      nextSelection: { kind: 'item', sectionId: 'awards', itemId: 'B' },
    }),
    { type: 'replace', url: '/cv-builder?id=doc-1&section=awards&entry=B', marker }
  );
  // Closing B leaves the history entry of the section, not a second copy of it.
  assert.deepEqual(
    planSelectionTransition({
      ...at('B'),
      currentMarker: marker,
      nextSelection: { kind: 'section', sectionId: 'awards' },
    }),
    { type: 'back', delta: -1 }
  );
  // Another section has no way back through this one.
  assert.deepEqual(
    planSelectionTransition({
      ...at('A'),
      currentMarker: marker,
      nextSelection: { kind: 'item', sectionId: 'projects', itemId: 'P' },
    }),
    { type: 'replace', url: '/cv-builder?id=doc-1&section=projects&entry=P', marker: null }
  );
});
