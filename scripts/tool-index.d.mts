/* The types of tool-index.mjs, for the test that writes the packaged tools (test/unit/tool-index.test.ts). */
export interface IndexedTool {
  tool: string;
  type: string;
  version: string;
  set: string;
  at?: number;
  label: string;
  icon: string;
  accepts: string[];
  settingsSchema?: string;
  package: string;
}
export function writeToolIndex(
  root: string,
  out: string,
  options?: { plicea?: string; metafiles?: object[] },
): Promise<{ plicea: string; tools: IndexedTool[] }>;
