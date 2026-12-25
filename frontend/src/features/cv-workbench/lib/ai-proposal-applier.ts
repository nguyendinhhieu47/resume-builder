/**
 * @file ai-proposal-applier.ts
 * @description Pure functions for applying AI-proposed content and design patches onto CvDetail.
 */

import type { CvContent, CvDetail, DesignConfig } from '@/contracts/cv.contract';

import { withHiddenEndDates } from './ai-content.ts';

/** The design of a CV that has none of its own yet. */
export const DESIGN_BASE = { paperSize: 'a4', fontSize: 10.5, lineHeight: 0.62, marginMm: 16 } as const;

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
      nextContent[key] = withHiddenEndDates(prevContent[key as keyof CvContent], val);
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
        ...DESIGN_BASE,
        ...prev.designConfig,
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
