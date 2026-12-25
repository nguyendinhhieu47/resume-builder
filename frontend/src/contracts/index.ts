/**
 * @file index.ts
 * @description Central contract barrel export.
 *
 * Re-exports all contract schemas and inferred types from the contracts module.
 * Serves as the Single Source of Truth for domain data transfer objects across
 * client components, server components, route handlers, and server actions.
 */

export * from './auth.contract';
export * from './cv.contract';
export * from './cover-letter.contract';
export * from './job-tracker.contract';
export * from './ai.contract';
export * from './billing.contract';
export * from './ats-report.contract';
export * from './telemetry.contract';
