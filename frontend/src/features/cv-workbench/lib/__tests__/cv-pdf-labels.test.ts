import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { getDocumentPdfLabels } from '../../../../lib/pdf-engine/pdf-labels.ts';
import { cvPdfLabels } from '../cv-pdf-labels.ts';
import { SAMPLE_CV_DATA } from '../sample-data.ts';

const cv = (designConfig: object, templateId = 'harvard-ats-clean') => ({
  ...SAMPLE_CV_DATA,
  templateId,
  designConfig: { paperSize: 'a4' as const, fontSize: 10.5, lineHeight: 0.62, marginMm: 16, ...designConfig },
});

describe('cvPdfLabels', () => {
  it("uses the reader's language when the CV has none of its own", () => {
    const labels = cvPdfLabels(cv({ documentLanguage: 'auto' }), 'vi');
    assert.equal(labels.docLang, 'vi');
    assert.equal(labels.experience, getDocumentPdfLabels('vi').experience);
  });

  it("prefers the CV's own language", () => {
    const labels = cvPdfLabels(cv({ documentLanguage: 'ko' }), 'vi');
    assert.equal(labels.docLang, 'ko');
    assert.equal(labels.present, getDocumentPdfLabels('ko').present);
  });

  it('uses a section title written by the user', () => {
    const labels = cvPdfLabels(cv({ sectionTitles: { skills: 'Tay nghề' } }), 'vi');
    assert.equal(labels.skills, 'Tay nghề');
    assert.equal(labels.education, getDocumentPdfLabels('vi').education);
  });

  it('ends the technologies label with the colon of the language', () => {
    assert.match(cvPdfLabels(cv({ documentLanguage: 'ja' }), 'en').technologies ?? '', /[^:]：$/);
    assert.match(cvPdfLabels(cv({ documentLanguage: 'en' }), 'ja').technologies ?? '', /[^：]:$/);
  });

  it('names the template', () => {
    assert.equal(cvPdfLabels(cv({}, 'monolith-dark'), 'en').templateName, 'Monolith Obsidian');
  });
});
