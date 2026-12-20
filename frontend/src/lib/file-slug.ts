/**
 * File-name slug for downloads: Latin accents are removed (`Lê Thị Hà` → `le-thi-ha`,
 * `đ` → `d`) while letters of other scripts (Japanese, Korean, Chinese, ...) are kept.
 */
export function toFileSlug(raw: string, fallback = 'resume'): string {
  const slug = raw
    .replace(/[đĐ]/g, 'd')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .normalize('NFC')
    .slice(0, 80);
  return slug || fallback;
}
