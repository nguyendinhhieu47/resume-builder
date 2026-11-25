/**
 * @file analyze-ats.action.ts
 * @description Server Action to trigger comprehensive ATS evaluation.
 *
 * Runs on the server (`'use server'`).
 * Dispatches analysis jobs to the scoring engine or mock data provider,
 * returning the AtsReport structure.
 */

'use server';

import type { AtsReport } from '@/contracts/ats-report.contract';
import { loadMockAtsReport } from '@/mocks';

/**
 * Result shape returned by analyzeAtsAction.
 */
export interface AnalyzeAtsResult {
  success: boolean;
  report?: AtsReport;
  error?: string;
}

/**
 * Server action to initiate an ATS analysis pass on a CV.
 *
 * @param cvId - Unique identifier of the CV to analyze
 * @returns Result containing the AtsReport or an error
 */
export async function analyzeAtsAction(cvId: string): Promise<AnalyzeAtsResult> {
  if (!cvId) {
    return { success: false, error: 'CV ID is required for ATS analysis' };
  }

  try {
    const report = await loadMockAtsReport();
    return { success: true, report };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ATS analysis service error';
    return { success: false, error: message };
  }
}
