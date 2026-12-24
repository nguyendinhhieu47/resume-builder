/**
 * A header holds one byte per character, so the password goes as its UTF-8 bytes: that is what the
 * API hashed. ASCII stays as typed.
 */
export function passwordHeader(password: string): string {
  return Array.from(new TextEncoder().encode(password), (byte) => String.fromCharCode(byte)).join('');
}
