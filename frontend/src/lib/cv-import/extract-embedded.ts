/**
 * @file extract-embedded.ts
 * @description Extracts embedded `forme-data.json` from EzCV-exported Forme PDFs
 * using Web-standard `DecompressionStream('deflate')` so it works identically
 * in browser and Node 20+ without loading WASM.
 */

const OBJECT_START = (id: string) => new RegExp(`\\b${id}\\s+0\\s+obj\\b`);

/**
 * Where the data that starts at `start` ends, by the length its object names: compressed data can
 * end in the very bytes that would otherwise be taken for the end of the line before `endstream`.
 */
function endByLength(text: string, head: string, start: number): number | null {
  const [, number, reference] = /\/Length\s+(\d+)(?:\s+\d+\s+(R)\b)?/.exec(head) ?? [];
  let length = number;
  if (reference) {
    const at = OBJECT_START(number).exec(text);
    length = (at && /^\s*(\d+)\s+endobj/.exec(text.slice(at.index + at[0].length, at.index + at[0].length + 40))?.[1]) || '';
  }
  if (!length) return null;
  const end = start + Number(length);
  return /^\r?\n?endstream/.test(text.slice(end, end + 11)) ? end : null;
}

function endByKeyword(text: string, start: number): number {
  for (const mark of ['\r\nendstream', '\nendstream', 'endstream']) {
    const end = text.indexOf(mark, start);
    if (end !== -1) return end;
  }
  return -1;
}

export async function extractEmbeddedEzcvData(pdfBytes: Uint8Array): Promise<unknown | null> {
  try {
    const text = new TextDecoder('latin1').decode(pdfBytes);
    const fsMatch = text.match(/\/F\s*\(forme-data\.json\)/);
    if (!fsMatch || fsMatch.index === undefined) return null;

    const fsStart = fsMatch.index;
    const fsRegion = text.slice(Math.max(0, fsStart - 250), fsStart + 250);
    const efMatch = fsRegion.match(/\/EF\s*<<\s*\/F\s+(\d+)\s+0\s+R\s*>>/);
    if (!efMatch) return null;

    const streamObjId = efMatch[1];
    const objMatch = text.match(OBJECT_START(streamObjId));
    if (!objMatch || objMatch.index === undefined) return null;

    const objStart = objMatch.index;
    const streamKeyword = text.indexOf('stream', objStart);
    if (streamKeyword === -1) return null;

    let streamDataStart = streamKeyword + 6;
    if (pdfBytes[streamDataStart] === 0x0d) streamDataStart++;
    if (pdfBytes[streamDataStart] === 0x0a) streamDataStart++;

    const objRegion = text.slice(objStart, streamKeyword);
    const endstreamPos =
      endByLength(text, objRegion, streamDataStart) ?? endByKeyword(text, streamDataStart);
    if (endstreamPos <= streamDataStart) return null;

    const rawBytes = new Uint8Array(endstreamPos - streamDataStart);
    rawBytes.set(pdfBytes.subarray(streamDataStart, endstreamPos));

    const isCompressed = objRegion.includes('/FlateDecode');

    let jsonBytes: Uint8Array;
    if (isCompressed) {
      if (typeof DecompressionStream === 'undefined') return null;
      const ds = new DecompressionStream('deflate');
      const writer = ds.writable.getWriter();
      // Broken data fails the reader as well, which is where it is handled.
      void writer.write(rawBytes).then(() => writer.close()).catch(() => {});

      const reader = ds.readable.getReader();
      const chunks: Uint8Array[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }

      const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
      jsonBytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        jsonBytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
    } else {
      jsonBytes = rawBytes;
    }

    const decoded = new TextDecoder('utf-8').decode(jsonBytes);
    const parsed: unknown = JSON.parse(decoded);
    return parsed;
  } catch {
    return null;
  }
}
