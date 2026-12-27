import type { CvDetail } from '@/contracts/cv.contract';
import { shownAddress } from '../../../lib/link-targets.ts';
import type { ResumePdfLabels } from '../../../lib/pdf-engine/pdf-theme.ts';
import { entryLine, exportContacts, exportSections, type ExportEntry, type ExportLink, type ExportSection } from './export-document.ts';
import { htmlLines } from './export-text.ts';

const STYLE =
  'body{font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#111;line-height:1.4}h1{margin:0;font-size:20pt}' +
  'h2{font-size:12pt;border-bottom:1px solid #333;padding-bottom:2px;margin-top:14px;text-transform:uppercase}' +
  'p{margin:2px 0 6px}ul{margin:4px 0 10px 18px}a{color:inherit}';

const escaped = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** `html` as a link. */
const linked = (html: string, href: string | undefined) => (href ? `<a href="${escaped(href)}">${html}</a>` : html);
const linkHtml = ({ text, href }: ExportLink) => linked(escaped(text), href);
/** As the PDF prints it, without https://. */
const addressHtml = ({ text, href }: ExportLink) => linkHtml({ text: shownAddress(text), href });
const inLines = (text: string) => htmlLines(escaped(text));
const list = (items: string[]) => (items.length > 0 ? `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>` : '');

function entryHtml(entry: ExportEntry): string {
  const safe = {
    ...entry,
    title: escaped(entry.title ?? ''),
    org: escaped(entry.org ?? ''),
    extras: entry.extras?.map(escaped),
    addresses: entry.addresses?.map((address) => ({ text: addressHtml(address) })),
    dates: escaped(entry.dates ?? ''),
  };
  const line = entryLine(safe, (text) => {
    const isTitle = text === safe.title.trim();
    return `<strong>${linked(text, isTitle ? entry.titleHref : undefined)}</strong>`;
  });
  const paragraphs = (entry.paragraphs ?? []).map((text) => `<p>${inLines(text)}</p>`).join('');
  const contacts = entry.contacts?.length ? `<p>${entry.contacts.map(linkHtml).join(' · ')}</p>` : '';
  return `<div>${line}${paragraphs}${contacts}${list((entry.bullets ?? []).map(inLines))}</div>`;
}

function sectionHtml(section: ExportSection): string {
  if (section.kind === 'text') return `<p>${inLines(section.text)}</p>`;
  if (section.kind === 'entries') return section.entries.map(entryHtml).join('');
  return list(
    section.pairs.map(({ label, value }) =>
      [label && `<strong>${escaped(label)}</strong>`, escaped(value)].filter(Boolean).join(': ')
    )
  );
}

/** The CV as a page of HTML, which Word opens as a document. */
export function cvWordHtml(cv: CvDetail, labels: ResumePdfLabels): string {
  const { fullName, title } = cv.content.personalInfo;
  const body = [
    fullName ? `<h1>${escaped(fullName)}</h1>` : '',
    title ? `<div><strong>${escaped(title)}</strong></div>` : '',
    `<div>${exportContacts(cv, labels).map(({ value, href }) => addressHtml({ text: value, href })).join(' | ')}</div>`,
    ...exportSections(cv, labels).map((section) => `<h2>${escaped(section.heading)}</h2>${sectionHtml(section)}`),
  ];
  return (
    `<!DOCTYPE html><html lang="${labels.docLang ?? 'en'}"><head><meta charset="utf-8"><title>${escaped(fullName ?? '')}</title>` +
    `<style>${STYLE}</style></head><body>\n${body.filter(Boolean).join('\n')}\n</body></html>`
  );
}
