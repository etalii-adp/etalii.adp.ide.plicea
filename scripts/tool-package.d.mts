/* The types of tool-package.mjs, for the tests that make packages with it (test/unit/tool-versions.test.ts). */
export function packageTool(
  folder: string,
  version: string,
  out: string,
  options?: { plicea?: string; metafiles?: object[]; npm?: boolean },
): Promise<string>;
/* what code bundled with the lent modules left as imports takes of each of them, by module (test/unit/packages.test.ts) */
export function takenIn(code: string): Record<string, string[]>;
