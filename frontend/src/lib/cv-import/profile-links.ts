/**
 * @file profile-links.ts
 * @description Finds the online profiles of a person: LinkedIn, GitHub and the like.
 */

import type { ProfileEntry } from '../../contracts/cv.contract.ts';

export const KNOWN_SOCIAL_HOST_RE =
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

export function inferSocialNetwork(url: string): string {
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

export function extractHandle(url: string): string {
  const clean = url.replace(/[.,;)]+$/, '').replace(/\/+$/, '');
  const parts = clean.split('/').filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1].replace(/^@/, '') : '';
}

export function isSocialUrl(url: string): boolean {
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

export function matchLabeledProfileToken(token: string): ProfileEntry | null {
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

export function enrichProfilesWithPdfLinks(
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
