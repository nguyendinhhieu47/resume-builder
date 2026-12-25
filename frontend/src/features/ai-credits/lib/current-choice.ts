import { requestSettings, type RequestSettings } from '@/lib/ai/ai-settings';
import { readAiSettings } from '@/lib/ai/ai-settings-store';

import { creditsNow, creditsReady } from './credits';
import { resolveProvider } from './ai-provider';

/**
 * The AI that answers a request sent now, also when another tab has just chosen it. Where that can be EzCV's, the balance is read first:
 * the free credits are given then.
 */
export async function requestChoice(): Promise<RequestSettings> {
  const saved = readAiSettings().provider;
  if (saved === 'ezcv' || (!saved && creditsNow().isRegistered)) await creditsReady();
  const settings = readAiSettings();
  return requestSettings({ ...settings, provider: resolveProvider(settings.provider, creditsNow()) });
}
