import { createRoleSampleCv, sampleAvatarUrl, type SampleRoleId } from '../../../lib/role-samples/index.ts';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/**
 * Loads a role's illustrated portrait as a `data:image/png` URI (the PDF engine only
 * accepts data URIs). Returns '' when it cannot be loaded, so the CV is still created.
 */
export async function loadSampleAvatar(role: SampleRoleId, fetchImpl: typeof fetch = fetch): Promise<string> {
  try {
    const res = await fetchImpl(sampleAvatarUrl(role));
    if (!res.ok) return '';
    const bytes = new Uint8Array(await res.arrayBuffer());
    return `data:image/png;base64,${bytesToBase64(bytes)}`;
  } catch {
    return '';
  }
}

/** A new-CV draft from a role sample, with its illustrated portrait filled in. */
export async function createRoleDraft(role: SampleRoleId, fetchImpl: typeof fetch = fetch) {
  const draft = createRoleSampleCv(role);
  const avatar = await loadSampleAvatar(role, fetchImpl);
  return { ...draft, content: { ...draft.content, personalInfo: { ...draft.content.personalInfo, avatar } } };
}
