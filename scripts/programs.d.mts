import type { SpawnSyncOptions, SpawnSyncReturns } from 'node:child_process';

export interface Computer {
  readonly platform?: string;
  readonly env?: Record<string, string | undefined>;
  readonly node?: string;
}
export function programOf(name: string, computer?: Computer): { command: string; before: string[] } | undefined;
export function runProgram(
  name: string,
  args: readonly string[],
  options?: SpawnSyncOptions,
): Pick<SpawnSyncReturns<string>, 'status' | 'error'> & { stdout: string | null; stderr: string | null };
