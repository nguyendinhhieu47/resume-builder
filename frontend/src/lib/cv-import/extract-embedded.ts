/**
 * @file extract-embedded.ts
 * @description Extracts embedded `forme-data.json` from EzCV-exported Forme PDFs
 * using Web-standard `DecompressionStream('deflate')` so it works identically
 * in browser and Node 20+ without loading WASM.
 */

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
    const objMatch = text.match(new RegExp(`\\b${streamObjId}\\s+0\\s+obj\\b`));
    if (!objMatch || objMatch.index === undefined) return null;

    const objStart = objMatch.index;
    const streamKeyword = text.indexOf('stream', objStart);
    if (streamKeyword === -1) return null;

    let streamDataStart = streamKeyword + 6;
    if (pdfBytes[streamDataStart] === 0x0d) streamDataStart++;
    if (pdfBytes[streamDataStart] === 0x0a) streamDataStart++;

    let endstreamPos = text.indexOf('\r\nendstream', streamDataStart);
    if (endstreamPos === -1) {
      endstreamPos = text.indexOf('\nendstream', streamDataStart);
    }
    if (endstreamPos === -1) {
      endstreamPos = text.indexOf('endstream', streamDataStart);
    }
    if (endstreamPos === -1 || endstreamPos <= streamDataStart) return null;

    const rawBytes = new Uint8Array(endstreamPos - streamDataStart);
    rawBytes.set(pdfBytes.subarray(streamDataStart, endstreamPos));

    const objRegion = text.slice(objStart, streamKeyword);
    const isCompressed = objRegion.includes('/FlateDecode');

    let jsonBytes: Uint8Array;
    if (isCompressed) {
      if (typeof DecompressionStream === 'undefined') return null;
      const ds = new DecompressionStream('deflate');
      const writer = ds.writable.getWriter();
      void writer.write(rawBytes).then(() => writer.close());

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
