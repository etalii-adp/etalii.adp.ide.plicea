/* The types of tool-npm.mjs, for the test that holds the tools' package.json files and documentation to it
   (test/unit/tool-npm.test.ts). */
export interface ToolFolder {
  set: string;
  tool: string;
  version?: string;
  folder: string;
}
export const SCOPE: string;
export const PREFIX: string;
export function packageName(tool: string): string;
export function comesWith(root?: string): string;
export function toolFolders(root?: string): ToolFolder[];
export function firstSentence(markdown: string): string | undefined;
export function packageOf(one: ToolFolder, root?: string): Record<string, unknown>;
export function packageText(one: ToolFolder, root?: string): string;
