/* what large.mjs gives a test that is written in TypeScript */
export const FILES: number;
export const COMMITS: number;
export const LEVEL: string;
export function nameOf(number: number): string;
export function fileOf(number: number): string;
export function makeLarge(
  folder: string,
  files?: number,
  conflict?: number,
  commits?: number,
): Promise<{ folder: string; git: (...args: string[]) => string }>;
