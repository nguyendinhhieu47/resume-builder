import type { JobApplication } from '@/contracts/job-tracker.contract';
import { apiClient } from '@/lib/api-client';
import { SEED_APPLICATIONS } from './seed-data';
import { hasActiveClientSession, readLocalJson, writeLocalJson } from './types';

const APPS_KEY = 'ezcv_applications_v1';

export function getLocalApplications(): JobApplication[] {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(APPS_KEY);
  if (!raw) {
    writeLocalJson(APPS_KEY, SEED_APPLICATIONS);
    return SEED_APPLICATIONS;
  }
  const parsed = readLocalJson<unknown>(APPS_KEY, SEED_APPLICATIONS);
  return Array.isArray(parsed) ? (parsed as JobApplication[]) : SEED_APPLICATIONS;
}

export function saveLocalApplications(items: JobApplication[]): void {
  writeLocalJson(APPS_KEY, items);
}

export async function fetchJobApplications(): Promise<JobApplication[]> {
  if (hasActiveClientSession()) {
    try {
      const data = await apiClient<{ items: JobApplication[] }>('/applications', {
        cache: 'no-store',
      });
      if (Array.isArray(data.items)) {
        saveLocalApplications(data.items);
        return data.items;
      }
    } catch {
      // Fall through to local mirror
    }
  }
  return getLocalApplications();
}

export async function createJobApplication(
  input: Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt' | 'contacts'>
): Promise<JobApplication> {
  if (hasActiveClientSession()) {
    try {
      const created = await apiClient<JobApplication>('/applications', {
        method: 'POST',
        body: { ...input, contacts: [] },
      });
      saveLocalApplications([created, ...getLocalApplications().filter((a) => a.id !== created.id)]);
      return created;
    } catch {
      // Fall through to local mirror
    }
  }

  const now = new Date().toISOString();
  const created: JobApplication = {
    ...input,
    id: crypto.randomUUID(),
    contacts: [],
    createdAt: now,
    updatedAt: now,
  };
  saveLocalApplications([created, ...getLocalApplications()]);
  return created;
}

export async function updateJobApplicationItem(
  id: string,
  patch: Partial<JobApplication>
): Promise<JobApplication | null> {
  if (hasActiveClientSession()) {
    try {
      const updated = await apiClient<JobApplication>(
        `/applications/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: patch,
        }
      );
      saveLocalApplications(getLocalApplications().map((a) => (a.id === id ? updated : a)));
      return updated;
    } catch {
      // Fall through to local mirror
    }
  }

  const all = getLocalApplications();
  const target = all.find((a) => a.id === id);
  if (!target) return null;
  const updated: JobApplication = {
    ...target,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  saveLocalApplications(all.map((a) => (a.id === id ? updated : a)));
  return updated;
}

export async function deleteJobApplicationItem(id: string): Promise<void> {
  if (hasActiveClientSession()) {
    try {
      await apiClient(`/applications/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch {
      // Mirror deletion locally even if offline
    }
  }
  saveLocalApplications(getLocalApplications().filter((a) => a.id !== id));
}
