import { requestSettings, type RequestSettings } from '@/lib/ai/ai-settings';
import { getAiSettings } from '@/lib/ai/ai-settings-store';

import { creditsNow, creditsReady } from '../hooks/use-credits';
import { resolveProvider } from './ai-provider';

/**
 * The AI that answers a request sent now. Where that can be EzCV's, the balance is read first:
 * the free credits are given then.
 */
export async function requestChoice(): Promise<RequestSettings> {
  const saved = getAiSettings().provider;
  if (saved === 'ezcv' || (!saved && creditsNow().isRegistered)) await creditsReady();
  const settings = getAiSettings();
  return requestSettings({ ...settings, provider: resolveProvider(settings.provider, creditsNow()) });
}
