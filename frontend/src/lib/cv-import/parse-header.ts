/**
 * @file parse-header.ts
 * @description The top of a CV: name, title, contact and profiles.
 */

import type { ProfileEntry } from '../../contracts/cv.contract.ts';
import { EMAIL_SEARCH_RE, stripMarkdownFormatting, URL_SEARCH_RE } from './text-lines.ts';

const PHONE_SEARCH_RE = /(?:\+?\d[\d\s().-]{7,18}\d)/;

const KNOWN_SOCIAL_HOST_RE =
  /\b(?:linkedin\.com|github\.com|gitlab\.com|behance\.net|dribbble\.com|kaggle\.com|medium\.com|substack\.com|stackoverflow\.com|leetcode\.com|twitter\.com|x\.com|youtube\.com)\/[^\s<>()|]+/gi;

const LABELED_PROFILE_NETWORKS: Array<{
  pattern: RegExp;
  network: string;
  buildUrl: (handle: string) => string;
}> = [
  { pattern: /^github$/i, network: 'GitHub', buildUrl: (h) => `https://github.com/${h}` },
  { pattern: /^linkedin$/i, network: 'LinkedIn', buildUrl: (h) => `https://linkedin.com/in/${h}` },
  { pattern: /^gitlab$/i, network: 'GitLab', buildUrl: (h) => `https://gitlab.com/${h}` },
  { pattern: /^behance$/i, network: 'Behance', buildUrl: (h) => `https://behance.net/${h}` },
  { pattern: /^dribbble$/i, network: 'Dribbble', buildUrl: (h) => `https://dribbble.com/${h}` },
  { pattern: /^kaggle$/i, network: 'Kaggle', buildUrl: (h) => `https://kaggle.com/${h}` },
  { pattern: /^medium$/i, network: 'Medium', buildUrl: (h) => `https://medium.com/@${h}` },
  { pattern: /^substack$/i, network: 'Substack', buildUrl: (h) => `https://${h}.substack.com` },
  { pattern: /^(?:x\s*\/\s*twitter|x|twitter)$/i, network: 'X / Twitter', buildUrl: (h) => `https://x.com/${h}` },
  { pattern: /^youtube$/i, network: 'YouTube', buildUrl: (h) => `https://youtube.com/@${h}` },
  { pattern: /^leetcode$/i, network: 'LeetCode', buildUrl: (h) => `https://leetcode.com/u/${h}` },
  { pattern: /^stack\s*overflow$/i, network: 'Stack Overflow', buildUrl: (h) => `https://stackoverflow.com/users/${h}` },
];

function inferSocialNetwork(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('linkedin.com')) return 'LinkedIn';
  if (lower.includes('github.com')) return 'GitHub';
  if (lower.includes('gitlab.com')) return 'GitLab';
  if (lower.includes('behance.net')) return 'Behance';
  if (lower.includes('dribbble.com')) return 'Dribbble';
  if (lower.includes('kaggle.com')) return 'Kaggle';
  if (lower.includes('medium.com')) return 'Medium';
  if (lower.includes('substack.com')) return 'Substack';
  if (lower.includes('stackoverflow.com')) return 'Stack Overflow';
  if (lower.includes('leetcode.com')) return 'LeetCode';
  if (lower.includes('twitter.com') || lower.includes('x.com')) return 'X / Twitter';
  if (lower.includes('youtube.com')) return 'YouTube';
  return 'Portfolio';
}

function extractHandle(url: string): string {
  const clean = url.replace(/[.,;)]+$/, '').replace(/\/+$/, '');
  const parts = clean.split('/').filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1].replace(/^@/, '') : '';
}

function isSocialUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('linkedin.com') ||
    lower.includes('github.com') ||
    lower.includes('gitlab.com') ||
    lower.includes('behance.net') ||
    lower.includes('dribbble.com') ||
    lower.includes('kaggle.com') ||
    lower.includes('medium.com') ||
    lower.includes('substack.com') ||
    lower.includes('stackoverflow.com') ||
    lower.includes('leetcode.com') ||
    lower.includes('twitter.com') ||
    lower.includes('x.com') ||
    lower.includes('youtube.com')
  );
}

function matchLabeledProfileToken(token: string): ProfileEntry | null {
  const m = token.match(/^([A-Za-z][A-Za-z\s/]{1,22}):\s*(.+)$/);
  if (!m) return null;
  const rawNet = m[1].trim();
  const rawHandle = m[2].trim().replace(/^@/, '');
  if (!rawHandle || /\s/.test(rawHandle)) return null;

  for (const spec of LABELED_PROFILE_NETWORKS) {
    if (spec.pattern.test(rawNet)) {
      return {
        id: crypto.randomUUID(),
        network: spec.network,
        username: rawHandle,
        url: spec.buildUrl(rawHandle),
        hidden: false,
      };
    }
  }
  return null;
}

function enrichProfilesWithPdfLinks(
  profiles: ProfileEntry[],
  links: readonly string[] | undefined
): ProfileEntry[] {
  if (!links || links.length === 0) return profiles;
  const httpLinks = [...new Set(links.filter((l) => /^https?:\/\//i.test(l)))];
  if (httpLinks.length === 0) return profiles;

  return profiles.map((p) => {
    const netKey = p.network.toLowerCase().replace(/[^a-z0-9]/g, '');
    const userKey = (p.username || '').toLowerCase().replace(/^@/, '');
    const match = httpLinks.find((link) => {
      const lower = link.toLowerCase();
      if (userKey && lower.includes(userKey) && (!netKey || lower.includes(netKey))) {
        return true;
      }
      return false;
    });
    return match ? { ...p, url: match } : p;
  });
}

export function parseHeaderLines(lines: string[], links?: readonly string[]) {
  const cleaned = lines
    .map((l) => stripMarkdownFormatting(l).replace(/^#+\s*/, '').trim())
    .filter(Boolean);

  let email = '';
  let phone = '';
  let website = '';
  let location = '';
  const profiles: ProfileEntry[] = [];
  const seenProfileKeys = new Set<string>();
  const nonContactLines: string[] = [];

  const pushProfile = (entry: ProfileEntry) => {
    const urlKey = entry.url.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
    const userKey = `${entry.network.toLowerCase()}:${(entry.username || '').toLowerCase()}`;
    if ((urlKey && seenProfileKeys.has(urlKey)) || seenProfileKeys.has(userKey)) return;
    if (urlKey) seenProfileKeys.add(urlKey);
    seenProfileKeys.add(userKey);
    profiles.push(entry);
  };

  for (const line of cleaned) {
    let remainder = line;

    const emailMatch = remainder.match(EMAIL_SEARCH_RE);
    if (emailMatch && !email) {
      email = emailMatch[0];
      remainder = remainder.replace(emailMatch[0], '');
    }

    const urlMatches = [
      ...(remainder.match(URL_SEARCH_RE) || []),
      ...(remainder.match(KNOWN_SOCIAL_HOST_RE) || []),
    ];
    for (const rawUrl of urlMatches) {
      const cleanUrl = rawUrl.replace(/[.,;)]+$/, '');
      const fullUrl = cleanUrl.startsWith('http') ? cleanUrl : `https://${cleanUrl}`;
      if (isSocialUrl(fullUrl)) {
        pushProfile({
          id: crypto.randomUUID(),
          network: inferSocialNetwork(fullUrl),
          username: extractHandle(fullUrl),
          url: fullUrl,
          hidden: false,
        });
      } else if (!website) {
        website = fullUrl;
      }
      remainder = remainder.replace(rawUrl, '');
    }

    const phoneMatch = remainder.match(PHONE_SEARCH_RE);
    if (phoneMatch && !phone && phoneMatch[0].replace(/\D/g, '').length >= 8) {
      phone = phoneMatch[0].trim();
      remainder = remainder.replace(phoneMatch[0], '');
    }

    const tokens = remainder
      .split(/\s{2,}|[|·•]/)
      .map((t) => t.trim())
      .filter(Boolean);

    let extractedLabeledProfile = false;
    const leftoverTokens: string[] = [];
    for (const tok of tokens) {
      const labeled = matchLabeledProfileToken(tok);
      if (labeled) {
        pushProfile(labeled);
        extractedLabeledProfile = true;
      } else {
        leftoverTokens.push(tok);
      }
    }

    const hadContact =
      Boolean(emailMatch) ||
      urlMatches.length > 0 ||
      (Boolean(phoneMatch) && phone.length > 0) ||
      extractedLabeledProfile;

    if (hadContact) {
      for (const tok of leftoverTokens) {
        if (!location && tok.length <= 45 && !/\d{4}/.test(tok)) {
          location = tok;
        }
      }
      continue;
    }

    nonContactLines.push(line);
  }

  let fullName = '';
  let title = '';
  const extraNarrative: string[] = [];

  for (const line of nonContactLines) {
    if (!fullName && line.length <= 65 && !/[.!?]$/.test(line)) {
      fullName = line;
      continue;
    }
    if (!title && line.length <= 100 && !/[.!?]$/.test(line)) {
      title = line;
      continue;
    }
    extraNarrative.push(line);
  }

  return {
    fullName,
    title,
    email,
    phone,
    location,
    website,
    profiles: enrichProfilesWithPdfLinks(profiles, links),
    extraSummary: extraNarrative.join(' '),
  };
}
