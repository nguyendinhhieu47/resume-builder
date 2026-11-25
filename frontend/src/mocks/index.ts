/**
 * @file index.ts
 * @description Mock data providers for UI-First development.
 *
 * Provides typed asynchronous loader functions for mock JSON datasets.
 * These loaders are referenced by `apiClient` and feature actions when
 * `NEXT_PUBLIC_USE_MOCK=true`.
 */

import type { AuthResponse } from '@/contracts/auth.contract';
import type { CvDetail } from '@/contracts/cv.contract';
import type { AtsReport, AtsProgressEvent } from '@/contracts/ats-report.contract';
import type { TelemetryDashboard } from '@/contracts/telemetry.contract';

/**
 * Loads mock authentication response.
 * @returns Promise resolving to mock AuthResponse payload
 */
export async function loadMockAuth(): Promise<AuthResponse> {
  const data = await import('./auth.mock.json');
  return data.default as unknown as AuthResponse;
}

/**
 * Loads mock CV detail.
 * @returns Promise resolving to mock CvDetail payload
 */
export async function loadMockCvDetail(): Promise<CvDetail> {
  const data = await import('./cv.mock.json');
  return data.default as unknown as CvDetail;
}

/**
 * Loads mock ATS analysis report.
 * @returns Promise resolving to mock AtsReport payload
 */
export async function loadMockAtsReport(): Promise<AtsReport> {
  const data = await import('./ats-report.mock.json');
  return data.default as unknown as AtsReport;
}

/**
 * Loads mock telemetry dashboard state.
 * @returns Promise resolving to mock TelemetryDashboard payload
 */
export async function loadMockTelemetry(): Promise<TelemetryDashboard> {
  const data = await import('./telemetry.mock.json');
  return data.default as unknown as TelemetryDashboard;
}

/**
 * Async generator that simulates a live stream of ATS progress events.
 * Used by SSE client mock mode.
 *
 * @yields AtsProgressEvent items across the analysis lifecycle
 */
export async function* generateMockAtsEvents(): AsyncIterable<AtsProgressEvent> {
  const stages: Array<{ stage: AtsProgressEvent['stage']; percentage: number; message: string }> = [
    { stage: 'parsing', percentage: 20, message: 'Parsing AST and semantic structure...' },
    { stage: 'keyword-extraction', percentage: 50, message: 'Extracting industry terms & competencies...' },
    { stage: 'scoring', percentage: 80, message: 'Evaluating ATS heuristics & density...' },
    { stage: 'generating-suggestions', percentage: 95, message: 'Formulating targeted recommendations...' },
    { stage: 'complete', percentage: 100, message: 'Analysis complete.' },
  ];

  for (const item of stages) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    yield item;
  }
}
