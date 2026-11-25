/**
 * @file index.ts
 * @description Public API barrel export for the ats-analyzer feature module.
 *
 * Strict isolation rule: External modules must only import through this barrel.
 */

export { AtsScoreCard } from './components/ats-score-card';
export type { AtsScoreCardProps } from './components/ats-score-card';

export { useAtsStream } from './hooks/use-ats-stream';
export type { AtsStreamState } from './hooks/use-ats-stream';

export { analyzeAtsAction } from './actions/analyze-ats.action';
export type { AnalyzeAtsResult } from './actions/analyze-ats.action';
