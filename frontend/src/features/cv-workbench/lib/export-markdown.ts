import type { CvDetail } from '@/contracts/cv.contract';
import type { ResumePdfLabels } from '../../../lib/pdf-engine/pdf-theme.ts';
import { entryLine, exportContacts, exportSections, type ExportEntry, type ExportSection } from './export-document.ts';
import { markdownItem, markdownLines } from './export-text.ts';

const bold = (text: string) => `**${text}**`;

/** With how to reach a person as the last paragraph. */
const paragraphsOf = ({ paragraphs = [], contacts = [] }: ExportEntry): string[] =>
  contacts.length > 0 ? [...paragraphs, contacts.map(({ text }) => text).join(' · ')] : paragraphs;

function sectionLines(section: ExportSection): string[] {
  if (section.kind === 'text') return [markdownLines(section.text)];
  if (section.kind === 'pairs') {
    return section.pairs.map(({ label, value }) => `- ${[label && bold(label), value].filter(Boolean).join(': ')}`);
  }
  if (section.isShort) {
    // All in one line, as the import takes the next line for another entry.
    return section.entries.map((entry) => {
      const paragraphs = paragraphsOf(entry).map((text) => text.replace(/\s+/g, ' '));
      return `- ${entryLine({ ...entry, extras: [...(entry.extras ?? []), ...paragraphs] }, bold)}`;
    });
  }
  return section.entries.flatMap((entry, index) => [
    ...(index > 0 ? [''] : []),
    `### ${entryLine(entry)}`,
    ...paragraphsOf(entry).flatMap((text) => [markdownLines(text), '']),
    ...(entry.bullets ?? []).map(markdownItem),
  ]);
}

/** The CV as Markdown. EzCV can import it again, so the headings keep the form its reader knows. */
export function cvMarkdown(cv: CvDetail, labels: ResumePdfLabels): string {
  const { fullName, title } = cv.content.personalInfo;
  const contacts = exportContacts(cv, labels);
  const lines = [
    ...(fullName ? [`# ${fullName}`] : []),
    ...(title ? [bold(title)] : []),
    ...(contacts.length > 0 ? ['', contacts.map(({ value }) => value).join(' · ')] : []),
    ...exportSections(cv, labels).flatMap((section) => ['', `## ${section.heading}`, ...sectionLines(section)]),
  ];
  return `${lines.join('\n').trim()}\n`;
}
