/** What someone who gets a PDF file can read out of it, for the tests. */
import { inflateSync } from 'node:zlib';

const START = Buffer.from('stream');
const END = Buffer.from('endstream');

/** The file itself and each of its streams, unpacked: attachments, metadata, drawing commands. */
export function pdfParts(file: Uint8Array): Buffer[] {
  const bytes = Buffer.from(file);
  const parts = [bytes];
  let at = 0;
  while ((at = bytes.indexOf(START, at)) !== -1) {
    let from = at + START.length;
    if (bytes[from] === 0x0d) from++;
    if (bytes[from] === 0x0a) from++;
    const to = bytes.indexOf(END, from);
    if (to === -1) break;
    try {
      parts.push(inflateSync(bytes.subarray(from, to)));
    } catch {
      // Not packed: it is in the file as it is.
    }
    at = to + END.length;
  }
  return parts;
}

/** Whether a text is anywhere in the file, in one of the ways a PDF writes text outside a page. */
export function hasBytes(parts: Buffer[], text: string): boolean {
  const utf16 = Buffer.from(text, 'utf16le').swap16();
  const hex = [Buffer.from(text), utf16].map((bytes) => bytes.toString('hex'));
  const forms = [Buffer.from(text), utf16, ...hex.flatMap((form) => [Buffer.from(form), Buffer.from(form.toUpperCase())])];
  return parts.some((part) => forms.some((form) => part.includes(form)));
}

/** The words on the pages, and the title and author a PDF reader shows. */
export async function readPdf(file: Uint8Array): Promise<{ text: string; info: string }> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await getDocument({ data: new Uint8Array(file), verbosity: 0 }).promise;
  let text = '';
  for (let number = 1; number <= pdf.numPages; number++) {
    const { items } = await (await pdf.getPage(number)).getTextContent();
    text += items.map((item) => ('str' in item ? item.str : '')).join(' ') + ' ';
  }
  const info = JSON.stringify(await pdf.getMetadata());
  await pdf.destroy();
  return { text, info };
}

/** For comparing texts whatever the line breaks and capitals. */
export const squash = (text: string) => text.replace(/\s+/g, '').toLowerCase();
