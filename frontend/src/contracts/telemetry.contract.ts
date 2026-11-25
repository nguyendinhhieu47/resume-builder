/**
 * @file telemetry.contract.ts
 * @description Telemetry and system monitoring contracts.
 *
 * This file defines the data structures for system health metrics,
 * performance monitoring, and real-time telemetry data used by the
 * system visualizers feature.
 *
 * @see src/features/system-visualizers/ for telemetry visualization components
 */

import { z } from 'zod';

/* =========================================================================
 * TELEMETRY SCHEMAS
 * ========================================================================= */

/**
 * Schema for a single system metric data point.
 */
export const MetricDataPointSchema = z.object({
  timestamp: z.string().datetime(),
  value: z.number(),
  unit: z.string(),
});

/**
 * Schema for system health status.
 */
export const SystemHealthSchema = z.object({
  service: z.string(),
  status: z.enum(['healthy', 'degraded', 'down', 'unknown']),
  latencyMs: z.number().min(0),
  uptime: z.number().min(0).max(100),
  lastChecked: z.string().datetime(),
});

/**
 * Schema for build/deployment telemetry.
 */
export const BuildTelemetrySchema = z.object({
  buildId: z.string(),
  status: z.enum(['pending', 'building', 'success', 'failed']),
  durationMs: z.number().min(0).nullable(),
  bundleSize: z.number().min(0).nullable(),
  timestamp: z.string().datetime(),
});

/**
 * Schema for the complete telemetry dashboard response.
 */
export const TelemetryDashboardSchema = z.object({
  services: z.array(SystemHealthSchema),
  metrics: z.record(z.string(), z.array(MetricDataPointSchema)),
  builds: z.array(BuildTelemetrySchema),
  lastUpdated: z.string().datetime(),
});

/* =========================================================================
 * INFERRED TYPES
 * ========================================================================= */

/** Single metric data point type. */
export type MetricDataPoint = z.infer<typeof MetricDataPointSchema>;

/** System health status type. */
export type SystemHealth = z.infer<typeof SystemHealthSchema>;

/** Build telemetry type. */
export type BuildTelemetry = z.infer<typeof BuildTelemetrySchema>;

/** Complete telemetry dashboard response type. */
export type TelemetryDashboard = z.infer<typeof TelemetryDashboardSchema>;
