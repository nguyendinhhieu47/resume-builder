/**
 * @file link-targets.ts
 * @description Where a text of a CV goes when it is pressed: in the PDF, in the Word file and on the
 * shared page. Only web, mail and phone addresses ever become a link; any other text stays text.
 */

/** "github.com/an": a name with dots, a port, a path. */
const BARE_ADDRESS = /^[\p{L}\d-]+(\.[\p{L}\d-]+)*\.\p{L}{2,}(:\d+)?([/?#].*)?$/u;

type Typed = string | null | undefined;

export function webHref(raw: Typed): string | undefined {
  const text = raw?.trim();
  if (!text || /\s/.test(text)) return undefined;
  const hasScheme = /^https?:\/\//i.test(text);
  if (!hasScheme && !BARE_ADDRESS.test(text)) return undefined;
  try {
    const url = new URL(hasScheme ? text : `https://${text}`);
    // "https://google.com@evil.example": it does not go where it seems to.
    return url.username || url.password ? undefined : url.href;
  } catch {
    return undefined;
  }
}

export function mailHref(raw: Typed): string | undefined {
  const text = raw?.trim();
  return text && /^[^\s@<>"?&#]+@[^\s@<>"?&#/]+\.[^\s@<>"?&#/.]+$/.test(text) ? `mailto:${text}` : undefined;
}

/**
 * One number only: "0901 234 567 / 0902 345 678" cannot be called, and "3812 3456 - 101" or
 * "3812 3456 (101)" would call a wrong one.
 */
export function telHref(raw: Typed): string | undefined {
  const text = raw?.trim() ?? '';
  if (!/^\+?[\d\s().-]+$/.test(text) || /\s-+\s|\(\d+\)$/.test(text)) return undefined;
  const isAbroad = text.startsWith('+');
  // "+44 (0)20": the zero is only for calls inside the country.
  const digits = (isAbroad ? text.replace('(0)', '') : text).replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 ? `tel:${isAbroad ? '+' : ''}${digits}` : undefined;
}

const USUAL_ADDRESS: Record<string, string> = {
  linkedin: 'https://www.linkedin.com/in/',
  github: 'https://github.com/',
};

/** The address of a profile, or the usual one of its name on LinkedIn and GitHub. */
export function profileHref({ network, username, url }: { network?: string; username?: string; url?: string }): string | undefined {
  // "an.nguyen" is a name, "github.com/an" an address.
  const typed = webHref(url) ?? (username?.includes('/') ? webHref(username) : undefined);
  if (typed) return typed;
  const start = USUAL_ADDRESS[(network ?? '').trim().toLowerCase()];
  const handle = username?.trim().replace(/^@/, '');
  return start && handle && !/[\s/@:]/.test(handle) ? `${start}${encodeURIComponent(handle)}` : undefined;
}

/** An address as it is printed. */
export function shownAddress(text: string): string {
  return webHref(text) ? text.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '') : text;
}
