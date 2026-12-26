/**
 * @file inflate.ts
 * @description Decompresses a part of an imported file, up to a limit: a small file can hold
 * gigabytes, and the tab would run out of memory.
 */

/** Far more than the text of any CV. */
export const MAX_INFLATED_BYTES = 50 * 1024 * 1024;

export async function inflate(
  compressed: Uint8Array,
  format: 'deflate' | 'deflate-raw',
  maxBytes = MAX_INFLATED_BYTES,
): Promise<Uint8Array> {
  const stream = new DecompressionStream(format);
  const writer = stream.writable.getWriter();
  // Broken data fails the reader as well, which is where it is handled.
  void writer.write(Uint8Array.from(compressed)).then(() => writer.close()).catch(() => {});

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      void reader.cancel().catch(() => {});
      throw new Error(`Holds more than ${maxBytes} bytes`);
    }
    chunks.push(value);
  }

  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}
