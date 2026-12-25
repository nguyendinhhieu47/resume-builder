import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DesignConfigSchema, type DesignConfig } from '../../../../contracts/cv.contract.ts';
import { getDocumentPdfLabels } from '../../../../lib/pdf-engine/pdf-labels.ts';
import { getTemplateSpec } from '../../../../lib/pdf-engine/template-specs.ts';
import { resumeDraftFromChoice } from '../../../../lib/workspace/create-resume-draft.ts';
import { RESUME_TEMPLATES } from '../../lib/templates.ts';
import { isDesignDefault, patchDesign, resetDesign, restoreDesign } from '../design/design-changes.ts';

const design = (value: Partial<DesignConfig>) => value as DesignConfig;

/** A template whose own size and margin are not the ones the contract fills in. */
const spec = getTemplateSpec('compact-dense');
const own = { paperSize: 'a4', fontSize: 9.5, marginMm: 12, lineHeight: 1.26 } as const;

/** What the PDF engine draws: an absent value follows the template. */
const drawn = (value: DesignConfig, templateId: string) => {
  const template = getTemplateSpec(templateId);
  return [
    value.fontSize ?? template.defaultBaseFontSize,
    value.marginMm ?? template.defaultMarginMm,
    value.lineHeight ?? template.defaultLineHeight,
    value.paperSize ?? 'a4',
  ];
};

describe('patchDesign', () => {
  it('writes what the sheet shows for every value that was absent, next to the change', () => {
    assert.deepEqual(patchDesign(undefined, { fontFamily: 'mono' }, spec), { ...own, fontFamily: 'mono' });
  });

  it('keeps the values that are already set', () => {
    const next = patchDesign(design({ marginMm: 20 }), { paperSize: 'letter' }, spec);
    assert.deepEqual(next, { ...own, marginMm: 20, paperSize: 'letter' });
  });

  it('removes a key set to undefined instead of keeping it empty', () => {
    const next = patchDesign(design({ fontFamily: 'mono' }), { fontFamily: undefined }, spec);
    assert.deepEqual(next, own);
    assert.equal('fontFamily' in next!, false);
  });

  it('gives the same object back when nothing changes, so no undo step is made', () => {
    const current = design({ marginMm: 14 });
    assert.equal(patchDesign(current, { marginMm: 14 }, spec), current);
    assert.equal(patchDesign(current, { paperSize: 'a4', fontSize: 9.5 }, spec), current);
    assert.equal(patchDesign(undefined, { fontFamily: undefined }, spec), undefined);
  });
});

describe('resetDesign', () => {
  it("writes the template's own values, as the server's copy is read with other ones filled in", () => {
    const reset = resetDesign(design({ paperSize: 'letter', fontSize: 12, primaryColor: '#000000' }), spec);
    assert.deepEqual(reset, own);
  });

  it('keeps the industry, the order of the sections and the headings the person typed', () => {
    const kept = {
      industry: 'creative' as const,
      sectionOrder: ['skills', 'experience'] as DesignConfig['sectionOrder'],
      sectionTitles: { skills: 'Đồ nghề của tôi' },
    };
    const reset = resetDesign(design({ marginMm: 20, ...structuredClone(kept) } as Partial<DesignConfig>), spec);
    assert.deepEqual(reset, { ...own, ...kept });
  });

  it('leaves the language and the headings alone: neither is part of how the sheet looks', () => {
    const kept = {
      documentLanguage: 'ja' as const,
      sectionTitles: { skills: getDocumentPdfLabels('ja').skills },
    };
    assert.deepEqual(resetDesign(design({ fontSize: 12, ...structuredClone(kept) }), spec), { ...own, ...kept });
  });
});

describe('after the contract has read the saved design', () => {
  it('draws every template the same after a reset and after a change', () => {
    for (const { id } of RESUME_TEMPLATES) {
      const template = getTemplateSpec(id);
      const changed = [
        resetDesign(design({ fontSize: 13, marginMm: 24 }), template),
        patchDesign(undefined, { primaryColor: '#059669' }, template)!,
      ];
      for (const value of changed) {
        const read = DesignConfigSchema.parse(JSON.parse(JSON.stringify(value)));
        assert.deepEqual(drawn(read, id), drawn(value, id), id);
        assert.deepEqual(drawn(read, id), [
          template.defaultBaseFontSize,
          template.defaultMarginMm,
          template.defaultLineHeight,
          'a4',
        ], id);
      }
      assert.equal(isDesignDefault(DesignConfigSchema.parse(changed[0]), template), true, id);
    }
  });
});

describe('isDesignDefault', () => {
  it("is true when the panel's values are absent or the template's own", () => {
    assert.equal(isDesignDefault(undefined, spec), true);
    assert.equal(isDesignDefault(design({}), spec), true);
    assert.equal(isDesignDefault(design(own), spec), true);
    assert.equal(isDesignDefault(design({ industry: 'business', sectionTitles: { skills: 'x' } }), spec), true);
    assert.equal(isDesignDefault(design({ documentLanguage: 'ja' }), spec), true);
    // No template is drawn from the stored line height.
    assert.equal(isDesignDefault(design({ lineHeight: 0.62 }), spec), true);
    assert.equal(isDesignDefault(design({ showAvatar: false }), spec), false);
    assert.equal(isDesignDefault(design({ marginMm: 16 }), spec), false);
    assert.equal(isDesignDefault(design({ paperSize: 'letter' }), spec), false);
  });

  it('is true for every new CV, whatever its template, language and start', () => {
    for (const mode of ['blank', 'sample'] as const) {
      for (const { id } of RESUME_TEMPLATES) {
        const { designConfig } = resumeDraftFromChoice(
          { mode, industry: 'business', docLang: 'ja', templateId: id },
          { uiLocale: 'vi', blankTitle: 'CV', resumeCount: 0 },
        );
        assert.equal(isDesignDefault(designConfig, getTemplateSpec(id)), true, `${mode} ${id}`);
      }
    }
  });
});

describe('restoreDesign', () => {
  it('brings the design from before the reset back and keeps what changed since', () => {
    const before = design({ ...own, fontSize: 12, sidebarPosition: 'left', industry: 'business' });
    const current = design({ ...own, industry: 'creative', showAvatar: false });
    assert.deepEqual(restoreDesign(current, before, spec), {
      ...own,
      industry: 'creative' as const,
      fontSize: 12,
      sidebarPosition: 'left',
    });
  });

  it('keeps a language and headings that were changed since the reset', () => {
    const before = design({ ...own, fontSize: 12, documentLanguage: 'ja' });
    const since = { documentLanguage: 'ko' as const, sectionTitles: { experience: 'Việc đã làm' } };
    assert.deepEqual(restoreDesign(design({ ...own, ...since }), before, spec), { ...own, fontSize: 12, ...since });
  });

  it('gives the current object back when the design is already there, so redo survives', () => {
    const before = design({ ...own, fontFamily: 'mono' });
    const sameAgain = design({ fontFamily: 'mono' });
    assert.equal(restoreDesign(sameAgain, before, spec), sameAgain);
    const empty = design({});
    assert.equal(restoreDesign(empty, design(own), spec), empty);
  });
});
