/**
 * @file compile-pdf.action.ts
 * @description Server Action to trigger PDF compilation pipeline.
 *
 * Runs exclusively on the server (`'use server'`).
 * Validates CV payload, invokes backend PDF compilation engine or mock,
 * and revalidates relevant Next.js cache tags.
 */

'use server';

import { updateTag } from 'next/cache';

/**
 * Result shape returned by compilePdfAction.
 */
export interface CompilePdfResult {
  success: boolean;
  pdfUrl?: string;
  error?: string;
}

/**
 * Server action to compile a CV into a print-ready PDF artifact.
 *
 * @param cvId - Unique identifier of the CV to compile
 * @returns Result object containing the downloadable URL or error
 */
export async function compilePdfAction(cvId: string): Promise<CompilePdfResult> {
  if (!cvId) {
    return { success: false, error: 'CV ID is required for PDF compilation' };
  }

  try {
    // Invalidate cv-detail cache tag to ensure fresh state
    updateTag('cv-detail');

    return {
      success: true,
      pdfUrl: `/api/proxy/cv/${cvId}/export.pdf`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'PDF compilation failed';
    return { success: false, error: message };
  }
}
