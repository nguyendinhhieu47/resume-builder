/**
 * @file index.ts
 * @description Public API barrel export for the cv-workbench feature module.
 *
 * Strict isolation rule: External modules must only import through this barrel.
 */

export { WorkbenchShell } from './components/workbench-shell';
export type { WorkbenchShellProps } from './components/workbench-shell';

export { BuilderToolbar } from './components/builder-toolbar';
export { EditorPanel } from './components/editor/editor-panel';
export { A4CanvasPreview } from './components/canvas/a4-canvas-preview';
export { AtsLiveAnalyzer } from './components/analyzer/ats-live-analyzer';
export { TemplateGallery } from './components/templates/template-gallery';
export { TemplatePickerPanel } from './components/templates/template-picker-panel';

export { useCvBuilder } from './hooks/use-cv-builder';
export type {
  UseCvBuilderReturn,
  BuilderSectionTab,
  BuilderViewMode,
  WorkbenchUrlParams,
} from './hooks/use-cv-builder';

export { evaluateAtsCompliance, auditBulletPoint } from './lib/ats-evaluator';
export type { AtsEvaluationResult, BulletAuditResult } from './lib/ats-evaluator';
export { SAMPLE_CV_DATA } from './lib/sample-data';
export { downloadTypstPdf } from './lib/export-utils';
export { RESUME_TEMPLATES, getTemplateById } from './lib/templates';
export type { CvTemplate } from './lib/templates';
