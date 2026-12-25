/** Which AI answers when the person has chosen one, and when they have not. */

import type { AiProvider } from '../../../contracts/ai.contract.ts';
import { ezcvAccess, type CreditsView } from './ezcv-access.ts';

const OTHERS: readonly string[] = ['builtin', 'openai', 'gemini', 'ollama'] satisfies AiProvider[];

/**
 * A saved choice wins. Without one it is EzCV AI for registered people and the templates for
 * guests. Where EzCV AI does not exist, or is not open to guests, having chosen it once does not
 * count.
 */
export function resolveProvider(saved: string | undefined, credits: CreditsView): AiProvider {
  if (saved && OTHERS.includes(saved)) return saved as AiProvider;
  const access = ezcvAccess(credits);
  if (access === 'off' || access === 'guest') return 'builtin';
  return credits.isRegistered || saved === 'ezcv' ? 'ezcv' : 'builtin';
}

/** The templates give themselves more than one name, such as `builtin-ats-xyz`. */
export const isTemplate = ({ provider }: { provider?: string }): boolean => provider?.startsWith('builtin') ?? false;
