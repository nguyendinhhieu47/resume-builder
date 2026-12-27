/**
 * A PDF is sent to strangers, and carries the CV as data so that EzCV can open it again. Nothing in
 * the file may tell more than its pages do.
 */
import './load-tsx.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import type { CvDetail } from '@/contracts/cv.contract';
import { extractEmbeddedEzcvData } from '../../cv-import/extract-embedded.ts';
import { parseJsonResume } from '../../cv-import/parse-json.ts';
import { cvPdfLabels } from '../../cv-pdf-labels.ts';
import { ALL_TEMPLATE_SPEC_IDS, getTemplateSpec } from '../template-specs.ts';
import { hasBytes, pdfParts, readPdf, squash } from './pdf-contents.ts';

const { generateResumePdfWithPageMap } = await import('../resume-pdf-document.tsx');
const { generateCoverLetterPdfBlob } = await import('../cover-letter-pdf-document.tsx');
const { renderDocumentPdfOnServer } = await import('../server-pdf-renderer.server.ts');

const realFetch = globalThis.fetch;
before(() => {
  globalThis.fetch = async (url) =>
    new Response(readFileSync(new URL(`../../../../public${url}`, import.meta.url)), {
      headers: { 'Content-Type': String(url).endsWith('.wasm') ? 'application/wasm' : 'font/ttf' },
    });
});
after(() => {
  globalThis.fetch = realFetch;
});

const PHOTO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** A CV with a word of its own in every place: `Seen…` where the pages show it, `Secret…` where not. */
function markedCv(): { cv: CvDetail; secrets: string[] } {
  const secrets: string[] = [];
  const secret = (place: string) => {
    const word = `Secret${place}`;
    secrets.push(word);
    return word;
  };
  let count = 0;
  const id = () => {
    const value = `5ec4e700-0000-4000-8000-${String(++count).padStart(12, '0')}`;
    secrets.push(value);
    return value;
  };
  /** The same entry, hidden and with a secret in every text. */
  const hidden = (entry: object, place: string) => ({
    id: id(),
    ...Object.fromEntries(
      Object.entries(entry).map(([key, value]) => {
        if (key === 'fluency' || typeof value === 'boolean') return [key, value];
        return [key, Array.isArray(value) ? [secret(`${place}${key}`)] : secret(`${place}${key}`)];
      })
    ),
    hidden: true,
  });
  const both = (entry: object, place: string) => [{ id: id(), hidden: false, ...entry }, hidden(entry, place)];

  const cv = {
    id: id(),
    docType: 'resume',
    ownerUsername: secret('Owner'),
    linkedResumeId: id(),
    title: secret('Title'),
    slug: secret('Slug'),
    templateId: 'harvard-ats-clean',
    status: 'draft',
    atsScore: 73,
    createdAt: secret('Created'),
    updatedAt: secret('Updated'),
    targetJobDescription: secret('JobDescription'),
    designConfig: {
      paperSize: 'a4',
      documentLanguage: 'en',
      fontSize: 10,
      lineHeight: 0.62,
      marginMm: 15,
      showAvatar: false,
      customCss: secret('Css'),
      note: secret('DesignNote'),
      // The CV has no awards on show, so their heading is on no page either.
      sectionTitles: { experience: 'SeenHeading', awards: secret('Heading'), unknown: secret('UnknownHeading') },
    },
    content: {
      targetJobDescription: secret('ContentJobDescription'),
      personalInfo: {
        fullName: 'Seen Name',
        title: 'SeenTitle',
        email: 'seen@example.com',
        phone: '0900 000 001',
        location: 'SeenCity',
        website: 'seen.example.com',
        summary: 'SeenSummary',
        dateOfBirth: '18/12/1997',
        avatar: PHOTO,
        note: secret('PersonalNote'),
      },
      profiles: [
        { id: id(), network: 'LinkedIn', username: 'seenhandle', url: 'https://www.linkedin.com/in/seenhandle', icon: secret('Icon'), hidden: false },
        // The name leads to the address.
        { id: id(), network: 'SeenNetwork', username: 'seenuser', url: 'https://seenaddress.example.com', hidden: false },
        // What is no address leads nowhere.
        { id: id(), network: 'SeenOther', username: 'seenother', url: secret('NoAddress'), hidden: false },
        // Here it has the address, not the network.
        { id: id(), network: secret('Network'), url: 'https://seenlink.example.com', hidden: false },
        // The same address twice is printed once.
        { id: id(), network: secret('TwiceNetwork'), username: secret('TwiceUser'), url: 'https://seenlink.example.com/', hidden: false },
        { id: id(), network: secret('HiddenNetwork'), username: secret('HiddenUser'), url: `https://${secret('HiddenAddress')}.example.com`, hidden: true },
      ],
      experience: both(
        { position: 'SeenPosition', company: 'SeenCompany', location: 'SeenPlace', startDate: '01/2020', endDate: secret('OldEndDate'), isCurrentRole: true, highlights: ['SeenBullet', ' '], note: secret('JobNote') },
        'Job'
      ),
      education: both({ institution: 'SeenSchool', degree: 'SeenDegree', field: 'SeenField', startDate: '2015', endDate: '2019', gpa: '3.8', highlights: ['SeenStudy'] }, 'School'),
      skills: both({ name: 'SeenSkill', category: secret('Category'), keywords: ['SeenKeyword'] }, 'Skill'),
      projects: both({ name: 'SeenProject', description: 'SeenAbout', url: 'seenproject.example.com', sourceUrl: 'seensource.example.com', technologies: ['SeenTool'], highlights: ['SeenResult'] }, 'Project'),
      languages: both({ language: 'SeenLanguage', fluency: 'fluent', certification: 'SeenIelts' }, 'Language'),
      certifications: both({ title: 'SeenCertificate', issuer: 'SeenIssuer', date: '2021', url: secret('CertificateNote'), description: 'SeenProof' }, 'Certificate'),
      awards: [hidden({ title: '', awarder: '', date: '', url: '', description: '' }, 'Award')],
      volunteer: both({ organization: 'SeenCharity', position: 'SeenHelper', location: 'SeenTown', startDate: '2018', endDate: '2019', url: secret('CharityAddress'), highlights: ['SeenHelp'] }, 'Charity'),
      interests: both({ name: 'SeenInterest', keywords: ['SeenHobby'] }, 'Interest'),
      references: both({ name: 'SeenReferee', position: 'SeenRole', company: 'SeenFirm', email: 'referee@example.com', phone: '0900 000 002', description: 'SeenWords' }, 'Referee'),
    },
  };
  return { cv: cv as unknown as CvDetail, secrets };
}

const { cv: MARKED, secrets: SECRETS } = markedCv();
const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

interface Attached {
  designConfig?: Record<string, unknown>;
  content: Record<string, unknown> & { personalInfo: Record<string, unknown> };
}

const attached = async (file: Uint8Array) => {
  const data = await extractEmbeddedEzcvData(file);
  assert.ok(data, 'the CV is attached');
  return data as Attached;
};

/** Every text in a value, without the names of the fields. */
const textsIn = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(textsIn) : [];

async function assertTellsNoMore(file: Uint8Array, secrets: string[]) {
  const parts = pdfParts(file);
  const { text, info } = await readPdf(file);
  const readable = squash(text + info);
  assert.deepEqual(secrets.filter((word) => hasBytes(parts, word) || readable.includes(squash(word))), []);
  assert.equal(hasBytes(parts, PHOTO.slice(PHOTO.indexOf(',') + 1)), false, 'the photo is switched off');
  return text;
}

/** Said on the page by a word in the CV's language, or without words. */
const SAID_OTHERWISE = new Set(['fluent']);

describe('a PDF tells no more than its pages', () => {
  it('finds the marks where they are, so that it would find a leak', () => {
    const packed = Buffer.from(JSON.stringify(MARKED));
    assert.deepEqual(SECRETS.filter((word) => !hasBytes([packed], word)), []);
  });

  for (const templateId of ALL_TEMPLATE_SPEC_IDS) {
    it(templateId, async () => {
      const cv = { ...MARKED, templateId };
      const { blob } = await generateResumePdfWithPageMap(cv, cvPdfLabels(cv, 'en'));
      const file = await bytesOf(blob);
      // A template with labelled contacts prints the network before the address.
      const isLabelled = getTemplateSpec(templateId).contactStyle === 'labelled';
      const secrets = SECRETS.filter((word) => !isLabelled || word !== 'SecretNetwork');
      const page = squash(await assertTellsNoMore(file, secrets));
      const { content } = await attached(file);
      const { profiles, ...rest } = content;
      const extra = textsIn(rest).filter((text) => !SAID_OTHERWISE.has(text) && !page.includes(squash(text)));
      assert.deepEqual(extra, [], 'attached, but on no page');
      assert.deepEqual(profiles, [
        { network: 'LinkedIn', username: 'seenhandle', url: 'https://www.linkedin.com/in/seenhandle' },
        { network: 'SeenNetwork', username: 'seenuser', url: 'https://seenaddress.example.com' },
        { network: 'SeenOther', username: 'seenother', url: '' },
        { network: isLabelled ? 'SecretNetwork' : '', url: 'https://seenlink.example.com' },
      ]);
    });
  }

  it('the address of a certificate is attached where its title leads to it', async () => {
    const url = 'https://certificates.example.com/7';
    const certifications = MARKED.content.certifications?.map((entry) => ({ ...entry, url }));
    const cv = { ...MARKED, content: { ...MARKED.content, certifications } };
    const { blob } = await generateResumePdfWithPageMap(cv, cvPdfLabels(cv, 'en'));
    const { content } = await attached(await bytesOf(blob));
    assert.deepEqual((content.certifications as { url?: string }[]).map((entry) => entry.url), [url]);
  });

  it('the file made on the server', async () => {
    const { pdf } = await renderDocumentPdfOnServer({ ...MARKED, locale: 'en' });
    await assertTellsNoMore(pdf, SECRETS);
  });

  it('its title is never the name the CV has in EzCV', async () => {
    const cv = { ...MARKED, content: { ...MARKED.content, personalInfo: { ...MARKED.content.personalInfo, fullName: '' } } };
    const { blob } = await generateResumePdfWithPageMap(cv, cvPdfLabels(cv, 'en'));
    await assertTellsNoMore(await bytesOf(blob), SECRETS);
  });

  it('a cover letter', async () => {
    const letter: CoverLetterDetail = {
      id: '5ec4e700-0000-4000-8000-00000000000a',
      docType: 'cover_letter',
      title: 'SecretLetterTitle',
      slug: 'secret-letter',
      templateId: 'harvard-ats-clean',
      content: {
        sender: { fullName: 'Seen Name' },
        recipient: { company: 'SeenCompany' },
        subject: 'SeenSubject',
        paragraphs: ['SeenParagraph'],
      } as CoverLetterDetail['content'],
      isPublic: false,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    const secrets = ['SecretLetterTitle', 'secret-letter', letter.id];
    for (const file of [await bytesOf(await generateCoverLetterPdfBlob(letter)), (await renderDocumentPdfOnServer(letter)).pdf]) {
      const { info } = await readPdf(file);
      await assertTellsNoMore(file, secrets);
      assert.match(info, /SeenSubject/);
    }
  });
});

describe('the photo', () => {
  const withPhoto = (templateId: string): CvDetail => ({
    ...MARKED,
    templateId,
    designConfig: { ...MARKED.designConfig!, showAvatar: true, avatarShape: 'rounded' },
  });

  it('is attached only on a template that draws it', async () => {
    const attachedOn = async (templateId: string) => {
      const cv = withPhoto(templateId);
      const { blob } = await generateResumePdfWithPageMap(cv, cvPdfLabels(cv, 'en'));
      const { content, designConfig } = await attached(await bytesOf(blob));
      return [content.personalInfo.avatar === PHOTO, designConfig?.avatarShape === 'rounded'];
    };
    const boxed = ALL_TEMPLATE_SPEC_IDS.filter((id) => getTemplateSpec(id).headerStyle === 'boxed-grid');
    assert.ok(boxed.length > 0);
    for (const id of boxed) assert.deepEqual(await attachedOn(id), [false, false], id);
    for (const id of ['harvard-ats-clean', 'photo-burgundy']) assert.deepEqual(await attachedOn(id), [true, true], id);
  });
});

describe('the industry', () => {
  it('is attached only where it chose the words on the page', async () => {
    const attachedWith = async (experience: CvDetail['content']['experience']) => {
      const design = { ...MARKED.designConfig!, industry: 'business' as const };
      const { personalInfo } = MARKED.content;
      const content = { personalInfo: { ...personalInfo, summary: '' }, experience } as CvDetail['content'];
      const cv = { ...MARKED, designConfig: design, content };
      const { blob } = await generateResumePdfWithPageMap(cv, cvPdfLabels(cv, 'en'));
      return (await attached(await bytesOf(blob))).designConfig?.industry;
    };
    // The jobs are under the person's own heading, or under the one of the industry.
    assert.equal(await attachedWith(MARKED.content.experience), undefined);
    const { blob } = await generateResumePdfWithPageMap(
      { ...MARKED, designConfig: { ...MARKED.designConfig!, industry: 'business', sectionTitles: {} } },
      cvPdfLabels({ designConfig: { ...MARKED.designConfig!, industry: 'business', sectionTitles: {} } }, 'en')
    );
    assert.equal((await attached(await bytesOf(blob))).designConfig?.industry, 'business');
  });
});

describe("one's own PDF imported again", () => {
  for (const templateId of ['harvard-ats-clean', 'modern-split', 'photo-burgundy', 'nordic-pastel']) {
    it(`${templateId}: shows the same`, async () => {
      const design = { ...MARKED.designConfig!, industry: 'business' as const, documentLanguage: 'vi' as const, sectionOrder: undefined };
      const cv = { ...MARKED, templateId, designConfig: design };
      const first = await generateResumePdfWithPageMap(cv, cvPdfLabels(cv, 'en'));
      const file = await bytesOf(first.blob);
      const draft = parseJsonResume(JSON.stringify(await extractEmbeddedEzcvData(file)), 'file name');
      const again = { ...MARKED, ...draft } as CvDetail;
      const second = await generateResumePdfWithPageMap(again, cvPdfLabels(again, 'en'));
      assert.equal(draft.title, 'Seen Name CV');
      assert.equal((await readPdf(await bytesOf(second.blob))).text, (await readPdf(file)).text);
    });
  }

  it('has every half-filled entry that its pages show', async () => {
    const entry = () => ({ id: crypto.randomUUID(), hidden: false });
    const job = () => ({ ...entry(), position: '', company: '', startDate: '', endDate: null, isCurrentRole: false, highlights: [] });
    const content = {
      ...MARKED.content,
      profiles: [],
      experience: [{ ...job(), location: 'Only Place' }, { ...job(), startDate: '2001', endDate: '2002' }, { ...job(), highlights: ['Only bullet'] }],
      education: [
        { ...entry(), institution: '', degree: '', field: '', startDate: '2003', endDate: '2004', highlights: [] },
        { ...entry(), institution: '', degree: '', field: '', startDate: '', endDate: null, gpa: '3.75', highlights: [] },
      ],
      projects: [{ ...entry(), name: '', description: '', technologies: ['OnlyTool'], highlights: [] }, { ...entry(), name: '', description: '', url: 'https://only.example', technologies: [], highlights: [] }],
      skills: [{ ...entry(), name: '', category: 'General', keywords: ['OnlySkill'] }],
      languages: [],
      certifications: [
        { ...entry(), title: '', issuer: 'Only Issuer', date: '' },
        { ...entry(), title: '', issuer: '', date: '2005' },
        { ...entry(), title: '', issuer: '', date: '', description: 'Only description' },
      ],
      awards: [],
      interests: [{ ...entry(), name: '', keywords: ['OnlyInterest'] }],
      volunteer: [{ ...job(), organization: 'Only Charity' }],
      references: [{ ...entry(), name: '', position: '', company: 'Only Referee' }],
    } as unknown as CvDetail['content'];
    const cv = { ...MARKED, templateId: 'harvard-ats-clean', designConfig: { ...MARKED.designConfig!, sectionOrder: undefined }, content };
    const file = await bytesOf((await generateResumePdfWithPageMap(cv, cvPdfLabels(cv, 'en'))).blob);
    const { text } = await readPdf(file);
    for (const word of ['Only Place', '2001', 'Only bullet', '2003', '3.75', 'OnlyTool', 'OnlySkill', 'Only Issuer', '2005', 'Only description', 'OnlyInterest', 'Only Charity', 'Only Referee']) {
      assert.ok(squash(text).includes(squash(word)), `${word} is on the page`);
    }
    const draft = parseJsonResume(JSON.stringify(await extractEmbeddedEzcvData(file)), 'file name');
    const again = { ...MARKED, ...draft } as CvDetail;
    const second = await generateResumePdfWithPageMap(again, cvPdfLabels(again, 'en'));
    assert.equal((await readPdf(await bytesOf(second.blob))).text, text);
    assert.equal(draft.content.interests?.[0].name, '');
    assert.equal(draft.content.skills[0].name, '');
  });
});
