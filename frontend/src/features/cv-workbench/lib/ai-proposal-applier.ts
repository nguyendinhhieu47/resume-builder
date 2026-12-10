/**
 * @file ai-proposal-applier.ts
 * @description Pure functions for applying AI-proposed content and design patches onto CvDetail
 * and formatting readable Before/After diffs.
 */

import type { CvContent, CvDetail, DesignConfig } from '@/contracts/cv.contract';

export function applyContentPatchToCv(
  prev: CvDetail,
  patch: Record<string, unknown>
): CvDetail {
  const prevContent = prev.content;
  const nextContent: Record<string, unknown> = {
    ...(prevContent as unknown as Record<string, unknown>),
  };

  for (const [key, val] of Object.entries(patch)) {
    if (
      key === 'personalInfo' &&
      val &&
      typeof val === 'object' &&
      !Array.isArray(val)
    ) {
      nextContent.personalInfo = {
        ...prevContent.personalInfo,
        ...(val as Record<string, unknown>),
      };
      continue;
    }

    if (val !== undefined) {
      nextContent[key] = val;
    }
  }

  return {
    ...prev,
    content: nextContent as unknown as CvContent,
    updatedAt: new Date().toISOString(),
  };
}

export function applyDesignPatchToCv(
  prev: CvDetail,
  payload: {
    templateId?: string;
    designConfig?: Partial<DesignConfig>;
  }
): CvDetail {
  const nextTemplateId =
    typeof payload.templateId === 'string' && payload.templateId.trim()
      ? payload.templateId.trim()
      : prev.templateId;

  const nextDesignConfig: DesignConfig | undefined = payload.designConfig
    ? {
        paperSize: prev.designConfig?.paperSize ?? 'a4',
        fontSize: prev.designConfig?.fontSize ?? 10.5,
        lineHeight: prev.designConfig?.lineHeight ?? 0.62,
        marginMm: prev.designConfig?.marginMm ?? 16,
        ...(prev.designConfig ?? {}),
        ...payload.designConfig,
      }
    : prev.designConfig;

  return {
    ...prev,
    templateId: nextTemplateId,
    designConfig: nextDesignConfig,
    updatedAt: new Date().toISOString(),
  };
}

function summarizeValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    const pretty = JSON.stringify(val, null, 2);
    if (pretty.length > 420) {
      return `${pretty.slice(0, 420)}\n…`;
    }
    return pretty;
  } catch {
    return String(val);
  }
}

export function formatDiffPreview(
  before: unknown,
  after: unknown
): { beforeText: string; afterText: string } {
  return {
    beforeText: summarizeValue(before),
    afterText: summarizeValue(after),
  };
}
