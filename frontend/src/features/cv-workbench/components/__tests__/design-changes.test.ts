import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { DesignConfig } from '../../../../contracts/cv.contract.ts';
import { getDocumentPdfLabels } from '../../../../lib/pdf-engine/pdf-labels.ts';
import { isDesignDefault, patchDesign, resetDesign, restoreDesign } from '../design/design-changes.ts';

const design = (value: Partial<DesignConfig>) => value as DesignConfig;

describe('patchDesign', () => {
  it('changes only what was chosen, so the other values keep following the template', () => {
    assert.deepEqual(patchDesign(undefined, { paperSize: 'letter' }), { paperSize: 'letter' });
  });

  it('removes a key set to undefined instead of keeping it empty', () => {
    const next = patchDesign(design({ fontFamily: 'mono', marginMm: 14 }), { fontFamily: undefined });
    assert.deepEqual(next, { marginMm: 14 });
    assert.equal('fontFamily' in next!, false);
  });

  it('gives the same object back when nothing changes, so no undo step is made', () => {
    const current = design({ marginMm: 14 });
    assert.equal(patchDesign(current, { marginMm: 14 }), current);
    assert.equal(patchDesign(undefined, { fontFamily: undefined }), undefined);
  });
});

describe('resetDesign', () => {
  it('is a value that is sent to the server, never undefined', () => {
    const reset = resetDesign(design({ paperSize: 'letter', fontSize: 12, primaryColor: '#000000' }));
    assert.equal(JSON.stringify({ designConfig: reset }), '{"designConfig":{}}');
  });

  it('keeps the industry, the order of the sections and the headings the person typed', () => {
    const reset = resetDesign(
      design({
        marginMm: 20,
        industry: 'creative',
        sectionOrder: ['skills', 'experience'],
        sectionTitles: { skills: 'Đồ nghề của tôi' },
      }),
    );
    assert.deepEqual(reset, {
      industry: 'creative',
      sectionOrder: ['skills', 'experience'],
      sectionTitles: { skills: 'Đồ nghề của tôi' },
    });
  });

  it('drops a heading that is only the default of a language, as the language goes back to automatic', () => {
    const builtIn = getDocumentPdfLabels('ja').skills;
    const reset = resetDesign(design({ documentLanguage: 'ja', sectionTitles: { skills: builtIn } }));
    assert.deepEqual(reset, {});
  });
});

describe('isDesignDefault', () => {
  it('is true when nothing the panel sets is stored', () => {
    assert.equal(isDesignDefault(undefined), true);
    assert.equal(isDesignDefault(design({})), true);
    assert.equal(isDesignDefault(design({ industry: 'business', sectionTitles: { skills: 'x' } })), true);
    assert.equal(isDesignDefault(design({ showAvatar: false })), false);
  });
});

describe('restoreDesign', () => {
  it('brings the design from before the reset back and keeps what changed since', () => {
    const before = design({ fontSize: 12, sidebarPosition: 'left', industry: 'business' });
    const current = design({ industry: 'creative', showAvatar: false });
    assert.deepEqual(restoreDesign(current, before), {
      industry: 'creative',
      fontSize: 12,
      sidebarPosition: 'left',
    });
  });
});
