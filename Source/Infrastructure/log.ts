export type ProgressLogger = (scope: string, ...args: unknown[]) => void;

/**
 * Progress log for long-running generation: shows up in the browser console,
 * stays silent under tests so `npm test` output stays readable.
 */
export const progressLog: ProgressLogger = (scope, ...args) => {
  if (import.meta.env.MODE !== 'test') console.log(`[${scope}]`, ...args);
};

/** Human-readable elapsed time: 840ms, 12.4s, 3m 05s. */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m ${String(Math.round((ms % 60_000) / 1000)).padStart(2, '0')}s`;
}
