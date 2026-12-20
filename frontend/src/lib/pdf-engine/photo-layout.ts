import type { DesignConfig, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import type { TemplateAvatarShape, TemplateStyleSpec } from './template-specs.ts';

/** Side-column sections: the template's own list, otherwise the shared two-column list. */
export function resolveSidebarKeys(
  spec: TemplateStyleSpec,
  fallback: Set<ResumeSectionOrderKey>
): Set<ResumeSectionOrderKey> {
  return spec.sidebarSectionKeys?.length ? new Set(spec.sidebarSectionKeys) : fallback;
}

/** Shared side-column sections of two-column templates. */
export const TWO_COL_SIDEBAR_KEYS = new Set<ResumeSectionOrderKey>([
  'skills',
  'languages',
  'certifications',
  'awards',
  'interests',
]);

/** Side-column sections of a template (its own list, otherwise the shared one). */
export function templateSidebarKeys(spec: TemplateStyleSpec): Set<ResumeSectionOrderKey> {
  return resolveSidebarKeys(spec, TWO_COL_SIDEBAR_KEYS);
}

/** Photo shape: the user's choice, then the template default, then a circle. */
export function resolveAvatarShape(spec: TemplateStyleSpec, design?: DesignConfig): TemplateAvatarShape {
  return design?.avatarShape ?? spec.defaultAvatarShape ?? 'circle';
}

/** Gap between columns; full-height sidebars need room on both sides of the colour edge. */
export function resolveTwoColGapPt(spec: TemplateStyleSpec): number {
  return spec.sidebarBleed ? 28 : 14;
}

/** True for the photo-template header layouts rendered by `pdf-headers-photo.tsx`. */
export function isPhotoHeaderStyle(style: string): boolean {
  return style.startsWith('photo-');
}
