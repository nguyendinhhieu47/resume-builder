/**
 * Full-height sidebar colour for two-column templates.
 *
 * The sidebar colour is painted as the PDF page background: a 1-pixel-high PNG stripe that
 * `Page backgroundSize="fill"` stretches over the whole page, margins included, on every page.
 * The encoder below has no dependencies (stored deflate blocks, CRC-32 and Adler-32 computed
 * here) so it runs the same in the browser and in Node.
 */

export interface SidebarStripeInput {
  pageWidthPt: number;
  marginPt: number;
  /** Sidebar width as a percentage of the content width (page minus margins minus gap). */
  sidebarWidthPct: number;
  gapPt: number;
  side: 'left' | 'right';
}

/** Stripe from the page edge on `side` to the middle of the column gap, in points. */
export function computeSidebarStripe(input: SidebarStripeInput): { startPt: number; endPt: number } {
  const { pageWidthPt, marginPt, sidebarWidthPct, gapPt, side } = input;
  const sidebarPt = (pageWidthPt - marginPt * 2 - gapPt) * (sidebarWidthPct / 100);
  const reach = marginPt + sidebarPt + gapPt / 2;
  return side === 'left' ? { startPt: 0, endPt: reach } : { startPt: pageWidthPt - reach, endPt: pageWidthPt };
}

export interface StripePngInput {
  pageWidthPt: number;
  startPt: number;
  endPt: number;
  stripeHex: string;
  pageHex: string;
  widthPx?: number;
}

function hexToRgb(hex: string): [number, number, number] {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = Number.parseInt(h.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [255, 255, 255];
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

let crcTable: Uint32Array | null = null;
function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function u32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function pngChunk(type: string, data: Uint8Array): number[] {
  const typed = new Uint8Array(4 + data.length);
  for (let i = 0; i < 4; i++) typed[i] = type.charCodeAt(i);
  typed.set(data, 4);
  return [...u32(data.length), ...typed, ...u32(crc32(typed))];
}

/** zlib stream made of stored (uncompressed) deflate blocks. */
function zlibStored(raw: Uint8Array): Uint8Array {
  const out: number[] = [0x78, 0x01];
  const max = 65535;
  for (let pos = 0; pos < raw.length || pos === 0; pos += max) {
    const len = Math.min(max, raw.length - pos);
    const final = pos + len >= raw.length ? 1 : 0;
    out.push(final, len & 0xff, (len >> 8) & 0xff, ~len & 0xff, (~len >> 8) & 0xff);
    for (let i = 0; i < len; i++) out.push(raw[pos + i]);
    if (final) break;
  }
  out.push(...u32(adler32(raw)));
  return Uint8Array.from(out);
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

/** 1-pixel-high RGB PNG as a data URI: `stripeHex` between start and end, `pageHex` elsewhere. */
export function encodeStripePng(input: StripePngInput): string {
  const widthPx = Math.max(2, Math.round(input.widthPx ?? 1200));
  const startPx = Math.round((input.startPt / input.pageWidthPt) * widthPx);
  const endPx = Math.round((input.endPt / input.pageWidthPt) * widthPx);
  const stripe = hexToRgb(input.stripeHex);
  const page = hexToRgb(input.pageHex);

  const row = new Uint8Array(1 + widthPx * 3); // filter byte 0, then RGB
  for (let x = 0; x < widthPx; x++) {
    const c = x >= startPx && x < endPx ? stripe : page;
    row.set(c, 1 + x * 3);
  }

  const ihdr = Uint8Array.from([...u32(widthPx), ...u32(1), 8, 2, 0, 0, 0]);
  const png = Uint8Array.from([
    137, 80, 78, 71, 13, 10, 26, 10,
    ...pngChunk('IHDR', ihdr),
    ...pngChunk('IDAT', zlibStored(row)),
    ...pngChunk('IEND', new Uint8Array(0)),
  ]);
  return `data:image/png;base64,${toBase64(png)}`;
}

/** The same for one colour over the whole page, as the dark papers need. */
export function encodePlainPng(hex: string): string {
  return encodeStripePng({ pageWidthPt: 1, startPt: 0, endPt: 1, stripeHex: hex, pageHex: hex, widthPx: 2 });
}
