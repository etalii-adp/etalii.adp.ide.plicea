/* The types of tool-package.mjs, for the tests that make packages with it (test/unit/tool-versions.test.ts). */
export function packageTool(
  folder: string,
  version: string,
  out: string,
  options?: { plicea?: string },
): Promise<string>;
