/**
 * @file index.ts
 * @description Public API barrel export for the system-visualizers feature module.
 *
 * Strict isolation rule: External modules must only import through this barrel.
 */

export { HeartbeatBar } from './components/heartbeat-bar';
export type { HeartbeatBarProps } from './components/heartbeat-bar';
