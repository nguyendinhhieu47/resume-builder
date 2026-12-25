/**
 * @file extract-docx.ts
 * @description Zero-dependency DOCX (OOXML ZIP) text extractor using standard Web Compression Streams (`DecompressionStream`).
 * Works identically in modern browsers and Node 20+ unit tests.
 */

import { CvImportError } from './normalize-cv.ts';
import { BULLET_PREFIX_RE } from './text-lines.ts';

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_DIR_SIGNATURE = 0x02014b50;
const LOCAL_HEADER_SIGNATURE = 0x04034b50;

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new CvImportError('DOCX_INVALID', 'DecompressionStream is unavailable in this environment');
  }
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  void writer.write(copy).then(() => writer.close());

  const chunks: Uint8Array[] = [];
  const reader = stream.readable.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }

  const totalLen = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.byteLength;
  }
  return out;
}

function findEntryBytes(zipBytes: Uint8Array, targetName: string): {
  compressionMethod: number;
  compressedData: Uint8Array;
} | null {
  if (zipBytes.length < 22) return null;

  // Scan backwards up to 64KB + 22 bytes for ZIP End of Central Directory record
  const minOffset = Math.max(0, zipBytes.length - 65557);
  let eocdOffset = -1;
  for (let i = zipBytes.length - 22; i >= minOffset; i--) {
    if (readUint32LE(zipBytes, i) === EOCD_SIGNATURE) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return null;

  const totalEntries = readUint16LE(zipBytes, eocdOffset + 10);
  const centralDirOffset = readUint32LE(zipBytes, eocdOffset + 16);
  if (centralDirOffset >= zipBytes.length) return null;

  const decoder = new TextDecoder('utf-8');
  let cursor = centralDirOffset;

  for (let i = 0; i < totalEntries && cursor + 46 <= zipBytes.length; i++) {
    if (readUint32LE(zipBytes, cursor) !== CENTRAL_DIR_SIGNATURE) break;

    const compressionMethod = readUint16LE(zipBytes, cursor + 10);
    const compressedSize = readUint32LE(zipBytes, cursor + 20);
    const fileNameLen = readUint16LE(zipBytes, cursor + 28);
    const extraLen = readUint16LE(zipBytes, cursor + 30);
    const commentLen = readUint16LE(zipBytes, cursor + 32);
    const localHeaderOffset = readUint32LE(zipBytes, cursor + 42);

    const fileNameStart = cursor + 46;
    const fileName = decoder.decode(zipBytes.subarray(fileNameStart, fileNameStart + fileNameLen));
    cursor = fileNameStart + fileNameLen + extraLen + commentLen;

    if (fileName !== targetName) continue;

    if (
      localHeaderOffset + 30 > zipBytes.length ||
      readUint32LE(zipBytes, localHeaderOffset) !== LOCAL_HEADER_SIGNATURE
    ) {
      return null;
    }
    const localNameLen = readUint16LE(zipBytes, localHeaderOffset + 26);
    const localExtraLen = readUint16LE(zipBytes, localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = Math.min(zipBytes.length, dataStart + compressedSize);
    return {
      compressionMethod,
      compressedData: zipBytes.subarray(dataStart, dataEnd),
    };
  }

  return null;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/** Word keeps the bullet of a list item in the paragraph's properties, not in its text. */
function isListItem(paragraph: string): boolean {
  const properties = /<w:pPr>([\s\S]*?)<\/w:pPr>/.exec(paragraph)?.[1] ?? '';
  const style = /<w:pStyle\s[^>]*w:val="([^"]*)"/.exec(properties)?.[1] ?? '';
  if (/^(?:heading|title)/i.test(style)) return false;
  const list = /<w:numId\s[^>]*w:val="(\d+)"/.exec(properties)?.[1];
  return list ? list !== '0' : /^List(?:Bullet|Number)/.test(style);
}

function extractParagraphsFromDocumentXml(xml: string): string {
  const paragraphs: string[] = [];
  const pMatches = xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g);

  for (const match of pMatches) {
    const pBody = match[1];
    // Preserve tabs, line breaks, and text runs inside each OOXML paragraph
    const tokenized = pBody
      .replace(/<w:tab(?:\s[^>]*)?\/>/g, '\t')
      .replace(/<w:(?:br|cr)(?:\s[^>]*)?\/>/g, '\n');

    let buffer = '';
    let pos = 0;
    const textTagRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = textTagRegex.exec(tokenized)) !== null) {
      const between = tokenized.slice(pos, tMatch.index);
      if (between.includes('\n')) {
        buffer += '\n';
      } else if (between.includes('\t')) {
        buffer += '  ';
      }
      buffer += decodeXmlEntities(tMatch[1]);
      pos = tMatch.index + tMatch[0].length;
    }
    const clean = buffer.replace(/[ \t]+\n/g, '\n').trim();
    if (clean) {
      paragraphs.push(isListItem(pBody) && !BULLET_PREFIX_RE.test(clean) ? `• ${clean}` : clean);
    }
  }

  return paragraphs.join('\n');
}

export async function extractDocxText(buffer: ArrayBuffer | Uint8Array): Promise<string> {
  const zipBytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const entry = findEntryBytes(zipBytes, 'word/document.xml');
  if (!entry) {
    throw new CvImportError('DOCX_INVALID', 'Invalid DOCX archive: word/document.xml not found');
  }

  let xmlBytes: Uint8Array;
  if (entry.compressionMethod === 0) {
    xmlBytes = entry.compressedData;
  } else if (entry.compressionMethod === 8) {
    try {
      xmlBytes = await inflateRawBytes(entry.compressedData);
    } catch {
      throw new CvImportError('DOCX_INVALID', 'Failed to decompress DOCX document.xml');
    }
  } else {
    throw new CvImportError('DOCX_INVALID', 'Unsupported DOCX compression method');
  }

  const xmlText = new TextDecoder('utf-8').decode(xmlBytes);
  const extracted = extractParagraphsFromDocumentXml(xmlText);
  if (!extracted.trim()) {
    throw new CvImportError('DOCX_INVALID', 'DOCX file contains no readable text');
  }
  return extracted;
}
