/**
 * @file export-cover-letter.ts
 * @description Cover Letter export utilities (Typst PDF, Word .doc, Markdown .md, JSON).
 */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { generateCoverLetterPdfBlob } from '@/lib/pdf-engine/cover-letter-pdf-document';

import { escapeHtml } from './letter-content';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function downloadCoverLetterPdf(letter: CoverLetterDetail): Promise<void> {
  const blob = await generateCoverLetterPdfBlob(letter);
  triggerDownload(blob, `${letter.slug || 'cover-letter'}.pdf`);
}

export function exportCoverLetterMarkdown(letter: CoverLetterDetail): void {
  const c = letter.content;
  const lines = [
    `# ${c.sender.fullName}`,
    c.sender.title ? `*${c.sender.title}*` : '',
    [c.sender.email, c.sender.phone, c.sender.location].filter(Boolean).join(' · '),
    '',
    c.date,
    '',
    c.recipient.name && `**${c.recipient.name}**`,
    c.recipient.title,
    c.recipient.company,
    c.recipient.address,
    '',
    c.subject ? `**RE: ${c.subject}**\n` : '',
    c.greeting,
    '',
    ...c.paragraphs.map((p) => `${p}\n`),
    c.signOff,
    '',
    c.sender.fullName,
  ].filter((l) => l !== undefined);

  triggerDownload(
    new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }),
    `${letter.slug || 'cover-letter'}.md`
  );
}

export function exportCoverLetterWord(letter: CoverLetterDetail): void {
  const c = letter.content;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body { font-family: Georgia, serif; font-size: 11pt; line-height: 1.5; color: #111827; max-width: 680px; margin: 24px auto; }
    h1 { margin: 0; font-size: 18pt; }
    .sub { color: #4b5563; font-size: 10pt; margin-bottom: 16px; border-bottom: 1px solid #d1d5db; padding-bottom: 10px; }
    p { margin: 0 0 12px 0; text-align: justify; }
  </style></head><body>
    <h1>${escapeHtml(c.sender.fullName)}</h1>
    <div class="sub">${[c.sender.title, c.sender.email, c.sender.phone, c.sender.location].filter(Boolean).map(escapeHtml).join(' | ')}</div>
    <p>${escapeHtml(c.date)}</p>
    <p>${[c.recipient.name && `<strong>${escapeHtml(c.recipient.name)}</strong>`, ...[c.recipient.title, c.recipient.company, c.recipient.address].map(escapeHtml)].filter(Boolean).join('<br/>')}</p>
    ${c.subject ? `<p><strong>RE: ${escapeHtml(c.subject)}</strong></p>` : ''}
    <p>${escapeHtml(c.greeting)}</p>
    ${c.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
    <p>${escapeHtml(c.signOff)}<br/><br/><strong>${escapeHtml(c.sender.fullName)}</strong></p>
  </body></html>`;

  triggerDownload(
    new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' }),
    `${letter.slug || 'cover-letter'}.doc`
  );
}

export function exportCoverLetterJson(letter: CoverLetterDetail): void {
  triggerDownload(
    new Blob([JSON.stringify(letter, null, 2)], { type: 'application/json' }),
    `${letter.slug || 'cover-letter'}.json`
  );
}
